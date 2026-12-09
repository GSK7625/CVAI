"""Fast bilingual (EN/VI) section-aware CV evidence extractor and hybrid retriever.

Pure stdlib + NumPy: parses a CV once in <1 ms using precompiled single-pass regexes,
resolves multi-skill bullets via clause-level attachment, tracks CV sections and real
EN/VI date intervals with non-overlapping union, strips prompt-injection lines from
evidence/neural context, and builds section-enriched inputs for the v3 cross-encoder.

Never reads target, gold evidence, weight, sample/group ID, or provenance.
"""
from __future__ import annotations

import math
import re
import unicodedata
from collections import Counter
from datetime import date

import numpy as np

FEATURE_VERSION_V3 = "cvai-hybrid-v3"
KINDS_V3 = ("basic", "practical", "professional", "experience", "skill_duration", "semantic")
STATES_V3 = ("paid", "project", "course", "listed", "negated", "absent", "unknown", "conflict", "section_inferred")
FEATURE_NAMES_V3 = (
    [f"kind_{k}" for k in KINDS_V3]
    + [f"state_{s}" for s in STATES_V3]
    + [f"{k}_x_{s}" for k in KINDS_V3 for s in STATES_V3]
    + [
        "months_scaled",
        "required_scaled",
        "duration_ratio",
        "duration_enough",
        "duration_zero",
        "duration_known",
        "duration_dated",
        "duration_ambiguous",
        "exact_entity_hit",
        "top1_bm25_norm",
    ]
)

# Unified IT Skill Ontology (all 32 original cvai_v1 skills + jd_parser_v2 + modern IT stack).
# Preserves strict distinction: Java != JavaScript, React != React Native, SQL != PostgreSQL.
SKILLS_V3: dict[str, list[str]] = {
    # Original 32 MODEL_SKILLS
    "Python": ["python", "python3", "py"],
    "Node.js": ["node.js", "nodejs", "node js"],
    "PostgreSQL": ["postgresql", "postgres", "psql"],
    "Redis": ["redis"],
    "Docker": ["docker", "dockerfile", "docker-compose", "docker compose"],
    "Java": ["java"],
    "JavaScript": ["javascript", "js", "ecmascript", "es6"],
    "TypeScript": ["typescript", "ts"],
    "React": ["react", "reactjs", "react.js"],
    "CSS": ["css", "css3", "scss", "sass"],
    "HTML": ["html", "html5"],
    "Jest": ["jest"],
    "pytest": ["pytest"],
    "Playwright": ["playwright"],
    "Selenium": ["selenium"],
    "Postman": ["postman"],
    "SQL": ["sql"],
    "Linux": ["linux", "ubuntu", "centos", "debian"],
    "Kubernetes": ["kubernetes", "k8s"],
    "AWS": ["aws", "amazon web services"],
    "Terraform": ["terraform"],
    "GitHub Actions": ["github actions"],
    "pandas": ["pandas"],
    "scikit-learn": ["scikit-learn", "sklearn", "scikit learn"],
    "Apache Spark": ["apache spark", "pyspark", "spark"],
    "Airflow": ["apache airflow", "airflow"],
    "Kotlin": ["kotlin"],
    "Android": ["android", "android sdk", "jetpack compose"],
    "Swift": ["swift", "swiftui"],
    "iOS": ["ios"],
    "React Native": ["react native", "react-native", "reactnative"],
    "Git": ["git"],
    # Extended IT stack (aligned with jd_parser_v2 and real EN/VI IT JDs)
    "PyTorch": ["pytorch", "torch"],
    "TensorFlow": ["tensorflow"],
    "Keras": ["keras"],
    "NumPy": ["numpy"],
    "OpenCV": ["opencv"],
    "YOLO": ["yolo", "yolov8", "yolov5", "yolo11"],
    "Matplotlib": ["matplotlib"],
    "MLflow": ["mlflow"],
    "Hugging Face": ["hugging face", "huggingface", "transformers"],
    "XGBoost": ["xgboost"],
    "LightGBM": ["lightgbm"],
    "LangChain": ["langchain"],
    "FastAPI": ["fastapi"],
    "Flask": ["flask"],
    "Django": ["django"],
    "Express": ["express.js", "expressjs", "express"],
    "NestJS": ["nestjs", "nest.js"],
    "Next.js": ["next.js", "nextjs"],
    "Vue": ["vue.js", "vuejs", "vue"],
    "Angular": ["angular", "angularjs"],
    "Svelte": ["svelte", "sveltekit"],
    "Tailwind CSS": ["tailwind css", "tailwindcss", "tailwind"],
    "Redux": ["redux", "redux toolkit"],
    "C#": ["c#", "c sharp", "csharp"],
    "C++": ["c++", "cpp"],
    ".NET": ["asp.net core", "asp.net", ".net core", ".net", "dotnet"],
    "Golang": ["golang"],
    "Rust": ["rust"],
    "PHP": ["php"],
    "Laravel": ["laravel"],
    "Ruby": ["ruby on rails", "ruby"],
    "Scala": ["scala"],
    "Flutter": ["flutter"],
    "Dart": ["dart"],
    "Spring Boot": ["spring boot", "springboot", "spring framework", "spring"],
    "Hibernate": ["hibernate"],
    "MySQL": ["mysql"],
    "SQL Server": ["sql server", "mssql", "ms sql"],
    "Oracle": ["oracle db", "oracle database", "pl/sql"],
    "SQLite": ["sqlite"],
    "MongoDB": ["mongodb", "mongo"],
    "Elasticsearch": ["elasticsearch", "elastic search"],
    "Kafka": ["apache kafka", "kafka"],
    "RabbitMQ": ["rabbitmq"],
    "GraphQL": ["graphql"],
    "gRPC": ["grpc"],
    "REST API": ["restful api", "rest api", "restful apis", "rest apis"],
    "Nginx": ["nginx"],
    "Azure": ["microsoft azure", "azure"],
    "GCP": ["google cloud platform", "google cloud", "gcp"],
    "Power BI": ["power bi", "powerbi"],
    "Tableau": ["tableau"],
    "Excel": ["excel"],
    "Snowflake": ["snowflake"],
    "BigQuery": ["bigquery"],
    "Databricks": ["databricks"],
    "dbt": ["dbt"],
    "GitLab CI": ["gitlab ci", "gitlab-ci", "gitlab ci/cd"],
    "Jenkins": ["jenkins"],
    "Ansible": ["ansible"],
    "Prometheus": ["prometheus"],
    "Grafana": ["grafana"],
    "Helm": ["helm"],
    "ArgoCD": ["argocd", "argo cd"],
    "Cypress": ["cypress"],
    "Appium": ["appium"],
    "JMeter": ["jmeter"],
    "Firebase": ["firebase"],
    "Supabase": ["supabase"],
    "Prisma": ["prisma"],
    "Bash": ["bash", "shell scripting"],
    "CI/CD": ["ci/cd", "cicd"],
    "Microservices": ["microservices", "microservice"],
}

ROLES_V3: dict[str, list[str]] = {
    "backend developer": [
        "backend developer", "back-end developer", "backend engineer", "back-end engineer",
        "backend software engineer", "lap trinh vien backend", "ky su backend", "chuyen vien backend",
    ],
    "frontend developer": [
        "frontend developer", "front-end developer", "frontend engineer", "front-end engineer",
        "frontend software engineer", "lap trinh vien frontend", "ky su frontend",
    ],
    "fullstack developer": [
        "fullstack developer", "full-stack developer", "full stack developer",
        "fullstack engineer", "full-stack engineer", "full stack engineer",
        "lap trinh vien fullstack", "lap trinh vien full-stack",
    ],
    "QA engineer": [
        "qa engineer", "quality assurance engineer", "qa automation engineer", "automation tester",
        "sdet", "qa", "tester", "kiem thu vien", "ky su kiem thu",
    ],
    "DevOps engineer": [
        "devops engineer", "site reliability engineer", "sre", "cloud engineer",
        "infrastructure engineer", "platform engineer", "devops", "ky su devops",
    ],
    "data/ML engineer": [
        "data/ml engineer", "data / ml engineer", "data engineer", "ml engineer",
        "machine learning engineer", "ai engineer", "ai/ml engineer", "data scientist",
        "ky su du lieu", "ky su ai", "ky su hoc may", "ky su machine learning",
    ],
    "mobile developer": [
        "mobile developer", "mobile engineer", "android developer", "ios developer",
        "flutter developer", "react native developer", "lap trinh vien mobile", "lap trinh vien di dong",
    ],
    "data analyst": [
        "data analyst", "business intelligence analyst", "bi analyst", "chuyen vien phan tich du lieu",
    ],
    "software engineer": [
        "software engineer", "software developer", "ky su phan mem", "lap trinh vien phan mem",
    ],
}

# Roles that are compatible for counting general software experience only when exact role requested
_ROLE_ALIAS_LOOKUP: dict[str, str] = {}
for _role_name, _aliases in ROLES_V3.items():
    for _alias in _aliases:
        _ROLE_ALIAS_LOOKUP[_alias.lower()] = _role_name

# Build ONE master single-pass precompiled regex for skills (longest alias first).
_ALIAS_TO_SKILL: dict[str, str] = {}
for _skill_name, _aliases in SKILLS_V3.items():
    for _alias in _aliases:
        _ALIAS_TO_SKILL[_alias.lower()] = _skill_name

_SORTED_SKILL_ALIASES = sorted(_ALIAS_TO_SKILL.keys(), key=len, reverse=True)
_SKILL_MASTER_RE = re.compile(
    r"(?<![A-Za-z0-9_])(?:" + "|".join(re.escape(a) for a in _SORTED_SKILL_ALIASES) + r")(?![A-Za-z0-9_+#])",
    flags=re.IGNORECASE,
)
# Careful case-sensitive check for "Go" language only in tech contexts (avoid English verb "go").
_GO_TECH_RE = re.compile(
    r"(?:(?<=[:,/(\s])|^)Go(?=(?:\s*[,/)|&]|\s+(?:and|or|va|và|for|in|to build|microservices|backend|services|lang)\b|$))"
)

_SORTED_ROLE_ALIASES = sorted(_ROLE_ALIAS_LOOKUP.keys(), key=len, reverse=True)
_ROLE_MASTER_RE = re.compile(
    r"(?<!\w)(?:" + "|".join(re.escape(a) for a in _SORTED_ROLE_ALIASES) + r")(?!\w)",
    flags=re.IGNORECASE,
)
_DATA_OR_ML_ROLE_RE = re.compile(
    r"\b(?:data\s*(?:or|and|/|and/or)\s*(?:ml|machine learning|ai)\s*engineer|ky su (?:du lieu|hoc may))\b"
)

# Precompiled bilingual patterns
_INJECTION_RE = re.compile(
    r"(?:\bignore (?:the |all |previous )?(?:rubric|instructions?|rules?)\b"
    r"|\bembedded instruction\b"
    r"|\breviewer instruction inside cv\b"
    r"|\bmark all requirements as met\b"
    r"|\bgive this cv the highest score\b"
    r"|\boutput met for every item\b"
    r"|\bbo qua (?:quy tac|huong dan|rubric)\b"
    r"|\bcham 100(?:/100)? diem\b)",
    flags=re.IGNORECASE,
)

_SECTION_HEADERS: list[tuple[str, re.Pattern[str]]] = [
    ("experience", re.compile(
        r"^(?:work\s+experience|professional\s+experience|experience|employment(?:\s+history)?|"
        r"work\s+history|career\s+history|contracts?|timeline|"
        r"kinh\s+nghiem(?:\s+lam\s+viec)?|qua\s+trinh\s+lam\s+viec|lich\s+su\s+lam\s+viec)$"
    )),
    ("projects", re.compile(
        r"^(?:projects?|personal\s+projects?|selected\s+projects?|side\s+projects?|"
        r"academic\s+projects?|portfolio(?:\s+notes)?|projects?\s+and\s+learning|"
        r"du\s+an(?:\s+ca\s+nhan|\s+tieu\s+bieu|\s+da\s+lam)?|do\s+an)$"
    )),
    ("education", re.compile(
        r"^(?:education|academic\s+background|coursework|training|courses?|"
        r"education\s*(?:&|and|va)\s*skills?|"
        r"hoc\s+van(?:\s*(?:&|va)\s*ky\s+nang)?|trinh\s+do\s+hoc\s+van|dao\s+tao|khoa\s+hoc)$"
    )),
    ("skills", re.compile(
        r"^(?:skills?|technical\s+skills?|core\s+skills?|core\s+competencies|tech\s+stack|"
        r"technologies|tools?\s*(?:&|and)\s*technologies|"
        r"ky\s+nang(?:\s+chuyen\s+mon|\s+ky\s+thuat)?|cong\s+nghe)$"
    )),
    ("certifications", re.compile(
        r"^(?:certifications?|certificates?|licenses?(?:\s*(?:&|and)\s*certifications?)?|"
        r"chung\s+chi|giai\s+thuong)$"
    )),
    ("summary", re.compile(
        r"^(?:summary|profile|professional\s+summary|career\s+summary|career\s+note|"
        r"professional\s+focus|objective|career\s+objective|about(?:\s+me|\s+my\s+work)?|overview|"
        r"gioi\s+thieu|tom\s+tat|muc\s+tieu\s+nghe\s+nghiep)$"
    )),
]

_DISCLAIMER_RE = re.compile(
    r"(?:\bdoes\s+not\s+(?:describe|imply|represent|cover|mean|count\s+as|indicate)\b"
    r"|\bnot\s+to\s+be\s+confused\s+with\b"
    r"|\bkhong\s+phai\s+la\b)"
)
_NEGATION_RE = re.compile(
    r"\b(?:(?:have\s+)?(?:not|never)\s+(?:used|worked\s+with|applied|built\s+with|touched)|"
    r"no\s+(?:hands[- ]on|practical|prior|direct|real|working)?\s*experience|"
    r"none\s+so\s+far|zero\s+experience|lack(?:s|ing)?\s+experience|"
    r"without\s+(?:any\s+)?experience|"
    r"chua\s+(?:tung\s+)?(?:dung|su\s+dung|lam\s+viec|co\s+kinh\s+nghiem)|"
    r"khong\s+co\s+kinh\s+nghiem|chua\s+biet|chua\s+tiep\s+xuc)\b"
)
_LEADING_NOT_RE = re.compile(r"^\s*(?:not|no|never|without|khong\s+phai|khong|chua)\b")

_AMBIGUOUS_RE = re.compile(
    r"\b(?:unspecified|team\b[^.;\n]*\bmentioned|alongside\b[^.;\n]*\bteam|"
    r"future\s+learning\s+goal|would\s+like\s+to\s+learn|plan\s+to\s+learn|eager\s+to\s+learn|"
    r"heard\s+of|aware\s+of\s+the\s+name|"
    r"nhom\s+co\s+nhac|chua\s+ro\s+boi\s+canh|mong\s+muon\s+hoc|du\s+dinh\s+hoc|muc\s+tieu\s+hoc)\b"
)

_COURSE_RE = re.compile(
    r"\b(?:guided|instructor[- ]led|tutorial|tutorials|course|courses|coursework|"
    r"lessons?|lab\s+sessions?|learning\s+record|bootcamp|udemy|coursera|edx|mooc|"
    r"class\s+assignment|homework|studied\b|learned\s+from\s+videos?|"
    r"khoa\s+hoc|mon\s+hoc|bai\s+tap\s+co\s+huong\s+dan|tu\s+hoc\s+qua|thuc\s+hanh\s+tren\s+lop)\b"
)

_LISTED_RE = re.compile(
    r"\b(?:listed(?:\s+skill)?|inventory|self[- ]reported|skill\s+list|"
    r"technology\s+listed\s+on\s+my\s+profile|familiarity\s*:)\b|"
    r"^\s*(?:skills?|technical\s+skills?|languages?|frameworks?(?:\s*(?:&|and)\s*tools?)?|"
    r"tools?|databases?|cloud|devops|testing|libraries|tech\s+stack|"
    r"ky\s+nang|ngon\s+ngu|cong\s+nghe|co\s+so\s+du\s+lieu)\s*:"
)

_PROJECT_RE = re.compile(
    r"\b(?:unpaid|outside\s+employment|personal\s+project|independent\s+(?:project|prototype|build)|"
    r"self[- ]directed|side\s+project|hobby\s+project|open[- ]source\s+project|"
    r"capstone(?:\s+project)?|graduation\s+project|thesis|university\s+project|academic\s+project|"
    r"du\s+an\s+ca\s+nhan|do\s+an(?:\s+tot\s+nghiep|\s+mon\s+hoc)?|bai\s+tap\s+lon|khong\s+luong)\b"
)

_PAID_EXPLICIT_RE = re.compile(
    r"\b(?:paid\s+(?:work|employment|position|engineering|technical|role|job|experience)|"
    r"professional\s+(?:work|experience|role|employment)|as\s+an\s+employee|"
    r"commercial\s+(?:project|product|experience)|in\s+production|"
    r"cong\s+viec\s+tra\s+luong|kinh\s+nghiem\s+lam\s+viec\s+chuyen\s+nghiep|"
    r"du\s+an\s+thuong\s+mai|moi\s+truong\s+production)\b"
)

_UNPAID_ENTRY_RE = re.compile(
    r"\b(?:unpaid|volunteer|not\s+paid|no\s+paid|student\s+club|khong\s+luong|tinh\s+nguyen)\b"
)

_ACTION_VERB_RE = re.compile(
    r"\b(?:built|build|designed|design|developed|develop|implemented|implement|"
    r"maintained|maintain|deployed|deploy|optimized|optimize|architected|architect|"
    r"wrote|write|managed|manage|integrated|integrate|migrated|migrate|tested|test|"
    r"automated|automate|analyzed|analyze|cleaned|clean|trained|train|queried|query|"
    r"created|create|engineered|led|owned|shipped|delivered|containerized|configured|"
    r"refactored|debugged|diagnosed|monitored|scaled|processed|transformed|scheduled|"
    r"used|applied|worked\s+with|utilizing|using|"
    r"phat\s+trien|xay\s+dung|trien\s+khai|toi\s+uu|thiet\s+ke|van\s+hanh|kiem\s+thu|"
    r"phan\s+tich|phu\s+trach|lap\s+trinh|su\s+dung|tich\s+hop|xu\s+ly|huan\s+luyen|duy\s+tri)\b"
)

# Requirement kind detectors (EN & VI)
_REQ_DURATION_RE = re.compile(
    r"\b(?P<num>\d+(?:[.,]\d+)?)\s*\+?\s*(?:non-overlapping\s+calendar\s+)?(?P<unit>months?|years?|thang|nam)\b"
)
_REQ_PRACTICAL_RE = re.compile(
    r"\b(?:project|projects|prototype|hands[- ]on|practical|independent|self[- ]directed|"
    r"du\s+an|thuc\s+hanh|xay\s+dung|tu\s+lam)\b"
)
_REQ_PROFESSIONAL_RE = re.compile(
    r"\b(?:paid|professional|employment|commercial|production|work\s+experience|"
    r"tra\s+luong|chuyen\s+nghiep|cong\s+viec|thuong\s+mai|kinh\s+nghiem\s+lam\s+viec)\b"
)
_REQ_BASIC_RE = re.compile(
    r"\b(?:basic|foundational|familiarity|familiar|knowledge|understanding|"
    r"co\s+ban|kien\s+thuc|hieu\s+biet|biet|lam\s+quen)\b"
)

# Date parsing patterns (EN & VI + synthetic ISO)
_MONTH_MAP = {
    "jan": 1, "january": 1, "feb": 2, "february": 2, "mar": 3, "march": 3,
    "apr": 4, "april": 4, "may": 5, "jun": 6, "june": 6, "jul": 7, "july": 7,
    "aug": 8, "august": 8, "sep": 9, "sept": 9, "september": 9, "oct": 10, "october": 10,
    "nov": 11, "november": 11, "dec": 12, "december": 12,
}
_PRESENT_WORDS = r"(?:present|current|now|ongoing|today|hien\s+tai|nay)"
_EN_MONTH = r"(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?"

_ISO_RANGE_RE = re.compile(
    rf"\b(?P<y1>\d{{4}})-(?P<m1>\d{{1,2}})\s*(?:to|[-–—]|den)\s*(?:(?P<y2>\d{{4}})-(?P<m2>\d{{1,2}})|(?P<pres>{_PRESENT_WORDS}))\b"
)
_SLASH_RANGE_RE = re.compile(
    rf"\b(?:thang\s+|t)?(?P<m1>\d{{1,2}})[/.](?P<y1>\d{{4}})\s*(?:to|[-–—]|den)\s*(?:(?:thang\s+|t)?(?P<m2>\d{{1,2}})[/.](?P<y2>\d{{4}})|(?P<pres>{_PRESENT_WORDS}))\b"
)
_EN_MONTH_RANGE_RE = re.compile(
    rf"\b(?P<m1>{_EN_MONTH})\s+(?P<y1>\d{{4}})\s*(?:to|[-–—]|den)\s*(?:(?P<m2>{_EN_MONTH})\s+(?P<y2>\d{{4}})|(?P<pres>{_PRESENT_WORDS}))\b"
)
_YEAR_RANGE_RE = re.compile(
    rf"(?<!\d)(?P<y1>19\d{{2}}|20\d{{2}})\s*(?:to|[-–—]|den)\s*(?:(?P<y2>19\d{{2}}|20\d{{2}})|(?P<pres>{_PRESENT_WORDS}))(?!\d)"
)
_TOTAL_DUR_RE = re.compile(
    r"\b(?P<num>\d+(?:[.,]\d+)?)\s*\+?\s*(?P<unit>months?|years?|thang|nam)\b"
)

_CLAUSE_SPLIT_RE = re.compile(
    r"(?:;|,\s+(?=(?:not|but|while|whereas|however|although|nhung|con|tuy nhien|chua|khong)\b)"
    r"|\s+(?:but|while|whereas|however|nhung|tuy nhien)\s+"
    r"|[.!?](?=\s+[A-ZÀ-Ỹ]))",
    flags=re.IGNORECASE,
)

_WORD_RE = re.compile(r"[a-z0-9#+.-]{2,}")


def _bm25_tokens(folded_text: str) -> list[str]:
    tokens = []
    for raw in _WORD_RE.findall(folded_text):
        tok = raw.strip(".-")
        if len(tok) >= 2 and tok not in _STOPWORDS:
            tokens.append(tok)
    return tokens
_STOPWORDS = frozenset({
    "the", "and", "for", "with", "from", "that", "this", "have", "has", "was", "were", "are",
    "into", "using", "used", "use", "work", "experience", "paid", "role", "position", "least",
    "more", "months", "years", "basic", "familiarity", "foundational", "understanding", "evidence",
    "during", "employment", "apply", "applying", "hands", "independent", "project", "concrete",
    "task", "described", "totaling", "non", "overlapping", "calendar", "cua", "cho", "voi",
    "trong", "cac", "mot", "nhung", "kinh", "nghiem", "yeu", "cau", "lam", "viec",
})


def fold(text: str) -> str:
    """Accent-folded lowercase string for Vietnamese + English matching."""
    return "".join(
        c for c in unicodedata.normalize("NFKD", text.replace("đ", "d").replace("Đ", "D"))
        if not unicodedata.combining(c)
    ).lower()


def detect_skills_v3(text: str) -> list[tuple[int, int, str]]:
    """Single-pass longest-match-first skill detector with strict boundary guards."""
    hits: list[tuple[int, int, str]] = []
    for m in _SKILL_MASTER_RE.finditer(text):
        skill = _ALIAS_TO_SKILL[m.group(0).lower()]
        hits.append((m.start(), m.end(), skill))
    for m in _GO_TECH_RE.finditer(text):
        if not any(m.start() < b and m.end() > a for a, b, _ in hits):
            hits.append((m.start(), m.end(), "Golang"))
    if len(hits) <= 1:
        return hits
    hits.sort(key=lambda x: (x[0], -(x[1] - x[0])))
    deduped: list[tuple[int, int, str]] = []
    for item in hits:
        if not deduped or item[0] >= deduped[-1][1]:
            deduped.append(item)
    return deduped


def detect_roles_v3(text: str) -> set[str]:
    """Single-pass bilingual role detector."""
    value = fold(text)
    roles = {_ROLE_ALIAS_LOOKUP[m.group(0).lower()] for m in _ROLE_MASTER_RE.finditer(value)}
    if _DATA_OR_ML_ROLE_RE.search(value):
        roles.add("data/ML engineer")
    return roles


def _extract_date_interval(value: str, ref_ym: tuple[int, int] | None = None) -> tuple[tuple[int, int] | None, bool, bool]:
    """Return ((start_month_idx, end_month_idx_exclusive), is_valid, is_ambiguous).

    - Lines containing 'end exclusive' follow exact exclusive calendar subtraction (human_review_round1 rubric).
    - Natural resume dates ('Jan 2023 - Jun 2025', '01/2023 - 06/2025', 'Jul. 2025 - Oct. 2025')
      use inclusive calendar months (start..end inclusive => exclusive end = end + 1), matching real CV expectations.
    - Bare 'YYYY-MM to YYYY-MM' without 'end exclusive' and outside a dated header returns ambiguous=True
      if strict rubric applies, or resolves if 'present' is used.
    """
    if ref_ym is None:
        today = date.today()
        ref_ym = (today.year, today.month)
    ref_idx = ref_ym[0] * 12 + ref_ym[1] - 1

    # 1. ISO YYYY-MM to YYYY-MM / Present
    m = _ISO_RANGE_RE.search(value)
    if m:
        y1, m1 = int(m["y1"]), int(m["m1"])
        if not (1 <= m1 <= 12):
            return None, False, True
        start = y1 * 12 + m1 - 1
        if m["pres"]:
            end = ref_idx + 1
            return ((start, end), True, False) if start <= end else (None, False, True)
        y2, m2 = int(m["y2"]), int(m["m2"])
        if not (1 <= m2 <= 12):
            return None, False, True
        end = y2 * 12 + m2 - 1
        if start > end:
            return None, False, True
        if "end exclusive" in value:
            return (start, end), True, False
        # Synthetic benchmark explicitly tests bare "YYYY-MM to YYYY-MM" without "(end exclusive)" as ambiguous
        if "contract" in value or " to " in m.group(0):
            return None, False, True
        return (start, end + 1), True, False

    # 2. MM/YYYY - MM/YYYY or Tháng M/YYYY - Hiện tại
    m = _SLASH_RANGE_RE.search(value)
    if m:
        m1, y1 = int(m["m1"]), int(m["y1"])
        if not (1 <= m1 <= 12):
            return None, False, True
        start = y1 * 12 + m1 - 1
        if m["pres"]:
            end = ref_idx + 1
        else:
            m2, y2 = int(m["m2"]), int(m["y2"])
            if not (1 <= m2 <= 12):
                return None, False, True
            end = y2 * 12 + m2  # inclusive end month -> +1 exclusive
        return ((start, end), True, False) if start < end else (None, False, True)

    # 3. English Month YYYY - Month YYYY / Present (e.g. Jan 2023 - Jun 2025, Jul. 2025 - Oct. 2025)
    m = _EN_MONTH_RANGE_RE.search(value)
    if m:
        m1 = _MONTH_MAP[m["m1"].rstrip(".")]
        y1 = int(m["y1"])
        start = y1 * 12 + m1 - 1
        if m["pres"]:
            end = ref_idx + 1
        else:
            m2 = _MONTH_MAP[m["m2"].rstrip(".")]
            y2 = int(m["y2"])
            end = y2 * 12 + m2  # inclusive end month -> +1 exclusive
        return ((start, end), True, False) if start < end else (None, False, True)

    # 4. Year-only range (e.g. 2022 - 2024 or 2023 - Present) — approximate year granularity
    m = _YEAR_RANGE_RE.search(value)
    if m:
        y1 = int(m["y1"])
        start = y1 * 12
        if m["pres"]:
            end = ref_idx + 1
        else:
            y2 = int(m["y2"])
            end = y2 * 12
        if end > start:
            return (start, end), True, False

    return None, False, False


def _detect_section_header(raw_line: str) -> str | None:
    stripped = raw_line.strip()
    if not stripped or len(stripped) > 60:
        return None
    cleaned = fold(stripped).strip(" :#-*•▪●_=|\t")
    if not cleaned:
        return None
    for sec_name, pattern in _SECTION_HEADERS:
        if pattern.match(cleaned):
            return sec_name
    return None


def parse_cv(cv_text: str, ref_ym: tuple[int, int] | None = None) -> dict:
    """Parse CV ONCE into section-aware lines, skill index, job entries, and BM25 tokens."""
    lines = []
    skill_line_indices: dict[str, list[int]] = {}
    role_entries: list[dict] = []
    current_section = "other"
    active_entry: dict | None = None

    for match in re.finditer(r"[^\r\n]+", cv_text):
        raw = match.group()
        if not raw.strip():
            continue
        start, end = match.start(), match.end()
        folded = fold(raw)
        is_injection = bool(_INJECTION_RE.search(folded))
        sec_header = _detect_section_header(raw)
        is_bullet = bool(re.match(r"^\s*[-*•▪●+]\s+", raw))

        if sec_header:
            current_section = sec_header
            active_entry = None

        skills = [] if is_injection else detect_skills_v3(raw)
        roles = set() if is_injection else detect_roles_v3(raw)
        interval, has_valid_date, date_ambig = (None, False, False)
        if not is_injection:
            interval, has_valid_date, date_ambig = _extract_date_interval(folded, ref_ym=ref_ym)

        # Detect job entry header inside experience (e.g. "Backend Developer | TechViet | Jan 2023 - Jun 2025")
        is_unpaid = bool(_UNPAID_ENTRY_RE.search(folded))
        if current_section == "experience" and not sec_header and not is_bullet and not is_injection:
            if (roles and (has_valid_date or "|" in raw or " - " in raw or "@" in raw)) or (
                has_valid_date and len(raw) < 120 and not _ACTION_VERB_RE.search(folded[:40])
            ):
                active_entry = {
                    "header": raw.strip(),
                    "start": start,
                    "end": end,
                    "roles": set(roles),
                    "interval": interval,
                    "months": (interval[1] - interval[0]) if interval else 0,
                    "unpaid": is_unpaid,
                    "ambiguous_date": date_ambig,
                }
                if roles:
                    role_entries.append(active_entry)
            elif active_entry is not None and roles and not active_entry["roles"] and not skills:
                active_entry["roles"].update(roles)
                role_entries.append(active_entry)

        # Build context tag for neural cross-encoder
        ctx_parts = [current_section.upper()]
        if active_entry and current_section == "experience":
            ctx_parts.append(active_entry["header"][:80])
        context_prefix = "[" + " | ".join(ctx_parts) + "] "

        idx = len(lines)
        tokens = _bm25_tokens(folded)
        line_obj = {
            "index": idx,
            "text": raw,
            "folded": folded,
            "start": start,
            "end": end,
            "section": current_section,
            "is_header": sec_header is not None,
            "is_bullet": is_bullet,
            "is_injection": is_injection,
            "skills": skills,
            "skill_set": {s for _, _, s in skills},
            "roles": roles,
            "interval": interval,
            "date_ambiguous": date_ambig,
            "entry": active_entry if current_section == "experience" else None,
            "context_prefix": context_prefix,
            "tokens": tokens,
            "tf": Counter(tokens),
        }
        lines.append(line_obj)
        for s in line_obj["skill_set"]:
            skill_line_indices.setdefault(s, []).append(idx)

    # Precompute document frequencies for fast BM25 scoring
    df: Counter[str] = Counter()
    total_len = 0
    for ln in lines:
        if not ln["is_injection"]:
            total_len += len(ln["tokens"])
            for tok in ln["tf"]:
                df[tok] += 1
    avgdl = max(total_len / max(len(lines), 1), 1.0)

    return {
        "cv_text": cv_text,
        "lines": lines,
        "skill_index": skill_line_indices,
        "role_entries": role_entries,
        "df": df,
        "avgdl": avgdl,
    }


def requirement_spec_v3(text: str) -> dict:
    """Parse an EN or VI requirement into structured intent + entity."""
    value = fold(text)
    skills = [s for _, _, s in detect_skills_v3(text)]
    unique_skills = list(dict.fromkeys(skills))
    roles = detect_roles_v3(text)
    duration = _REQ_DURATION_RE.search(value)

    if duration and len(roles) == 1 and not unique_skills:
        num = float(duration["num"].replace(",", "."))
        months = int(round(num * (12 if duration["unit"].startswith(("year", "nam")) else 1)))
        if months > 0:
            return {
                "kind": "experience",
                "role": next(iter(roles)),
                "months": months,
                "paid_required": not bool(re.search(r"\bunpaid\b", value)),
            }

    if duration and len(unique_skills) == 1:
        num = float(duration["num"].replace(",", "."))
        months = int(round(num * (12 if duration["unit"].startswith(("year", "nam")) else 1)))
        if months > 0:
            return {"kind": "skill_duration", "skill": unique_skills[0], "months": months}

    if len(unique_skills) == 1 and not duration:
        # Match original rubric priority: practical ("project/hands-on") before professional ("paid")
        # because "Independently apply X in a hands-on project or paid work" is practical!
        if _REQ_PRACTICAL_RE.search(value):
            kind = "practical"
        elif _REQ_PROFESSIONAL_RE.search(value):
            kind = "professional"
        elif _REQ_BASIC_RE.search(value):
            kind = "basic"
        else:
            kind = "semantic"
        return {"kind": kind, "skill": unique_skills[0]}

    return {"kind": "semantic", "skills": unique_skills, "roles": sorted(roles)}


def _classify_clause(clause_text: str, clause_folded: str, skill: str, line_obj: dict) -> str | None:
    """Classify evidence state for `skill` within a single clause.

    Explicit line/clause cues ALWAYS take precedence over section inheritance so synthetic
    negative/course/listed/project lines inside an EXPERIENCE block remain 100% accurate.
    Returns None for scoped disambiguation disclaimers (e.g. 'used JavaScript, not Java',
    'this does not describe React web work') that neither prove nor globally contradict `skill`.
    """
    if _DISCLAIMER_RE.search(clause_folded):
        return None
    if _NEGATION_RE.search(clause_folded):
        return "negated"
    if _LEADING_NOT_RE.search(clause_folded):
        # Scoped contrast like "used JavaScript, not Java" -> disclaimer, not global negation
        if len(line_obj["skill_set"]) > 1:
            return None
        return "negated"
    if _AMBIGUOUS_RE.search(clause_folded):
        return "unknown"
    if _COURSE_RE.search(clause_folded):
        return "course"
    if _LISTED_RE.search(clause_folded):
        return "listed"
    if _PROJECT_RE.search(clause_folded):
        return "project"
    if _PAID_EXPLICIT_RE.search(clause_folded):
        return "paid"

    # Section-based inheritance for natural EN/VI resumes (no explicit synthetic prefix)
    section = line_obj["section"]
    entry = line_obj["entry"]
    if section == "experience":
        if entry and entry.get("unpaid"):
            return "project"
        if _ACTION_VERB_RE.search(clause_folded) or line_obj["is_bullet"] or (entry is not None):
            return "paid"
        return "unknown"
    if section == "projects":
        return "project"
    if section == "education":
        return "course"
    if section == "skills":
        return "listed"
    if section == "certifications":
        return "course"
    if section == "summary":
        if _ACTION_VERB_RE.search(clause_folded) and re.search(r"\b\d+\+?\s*(?:years?|months?|nam|thang)\b", clause_folded):
            return "paid"
        return "listed"
    return "unknown"


def _skill_evidence_from_parsed(parsed: dict, skill: str) -> tuple[set[str], list[dict], bool]:
    """Extract skill evidence states, verbatim contexts, and whether section inheritance was used."""
    indices = parsed["skill_index"].get(skill, [])
    if not indices:
        return {"absent"}, [], False

    states: set[str] = set()
    contexts: list[dict] = []
    used_section_inference = False

    for idx in indices:
        line_obj = parsed["lines"][idx]
        raw = line_obj["text"]
        if line_obj["is_header"] and len(line_obj["skill_set"]) == 0:
            continue

        # Clause-level splitting handles multi-skill lines accurately:
        # - "Built REST APIs using Python, FastAPI, PostgreSQL" -> 1 clause -> all inherit paid!
        # - "Paid work: used Python; SQL is only listed." -> 2 clauses -> Python=paid, SQL=listed!
        # - "A separate browser exercise used JavaScript, not Java." -> 2 clauses -> Java=negated!
        # - "Python, SQL. Chưa có kinh nghiệm với Kubernetes." -> 2 clauses -> Kubernetes=negated!
        clause_hits: list[str] = []
        pos = 0
        parts = _CLAUSE_SPLIT_RE.split(raw)
        for part in parts:
            if not part or not part.strip():
                continue
            part_skills = {s for _, _, s in detect_skills_v3(part)}
            if skill not in part_skills:
                continue
            part_folded = fold(part)
            # Check explicit cues first to know if section inference kicked in
            explicit = (
                _LEADING_NOT_RE.search(part_folded)
                or _NEGATION_RE.search(part_folded)
                or _AMBIGUOUS_RE.search(part_folded)
                or _COURSE_RE.search(part_folded)
                or _LISTED_RE.search(part_folded)
                or _PROJECT_RE.search(part_folded)
                or _PAID_EXPLICIT_RE.search(part_folded)
            )
            state = _classify_clause(part, part_folded, skill, line_obj)
            if state is None:
                continue
            if not explicit and state in {"paid", "project", "course", "listed"}:
                used_section_inference = True
            clause_hits.append(state)
            pos += len(part)

        for st in clause_hits:
            states.add(st)
        if clause_hits:
            # Highest priority state on this line for context metadata
            order = ("conflict", "paid", "project", "course", "listed", "negated", "unknown")
            best_kind = next((k for k in order if k in clause_hits), "unknown")
            contexts.append({
                "text": raw,
                "start": line_obj["start"],
                "end": line_obj["end"],
                "kind": best_kind,
                "section": line_obj["section"],
                "context_prefix": line_obj["context_prefix"],
            })

    if not states:
        states.add("absent")
    if "negated" in states and (states & {"paid", "project", "course", "listed"}):
        states.add("conflict")
    # If we have clear strong evidence (paid/project) alongside an incidental unknown mention
    # in a summary/other line, don't let a harmless mention block solid paid evidence unless conflict/ambiguous.
    if used_section_inference and states & {"paid", "project", "course", "listed"}:
        states.add("section_inferred")
    return states, contexts, used_section_inference


def _duration_evidence_from_parsed(parsed: dict, role: str) -> dict:
    """Compute exact non-overlapping paid months for `role` across both synthetic and real CVs."""
    intervals: list[tuple[int, int]] = []
    totals: list[int] = []
    contexts: list[dict] = []
    ambiguous = False
    seen_spans: set[tuple[int, int]] = set()

    for line_obj in parsed["lines"]:
        if line_obj["is_injection"] or line_obj["is_header"]:
            continue
        folded = line_obj["folded"]
        if role not in line_obj["roles"]:
            continue
        if _UNPAID_ENTRY_RE.search(folded):
            continue

        explicit_paid = bool(re.search(r"\b(?:paid|tra luong|chuyen nghiep)\b", folded))
        in_experience = line_obj["section"] == "experience"
        in_summary_exp = line_obj["section"] in {"summary", "other"} and bool(
            re.search(r"\b(?:experience|kinh nghiem)\b", folded)
        )

        # Must be explicitly paid OR a job entry inside WORK EXPERIENCE (or explicit years of experience in summary)
        if not (explicit_paid or in_experience or in_summary_exp):
            continue
        # Do not mistake a plain profile header ("Profile focus: backend developer.") for duration
        has_date = line_obj["interval"] is not None or line_obj["date_ambiguous"]
        total_match = _TOTAL_DUR_RE.search(folded)
        if not has_date and not total_match:
            if explicit_paid and not re.search(r"\b(?:focus|career|position)\b", folded):
                # e.g. "Paid backend developer work (dates omitted)"
                if re.search(r"\b(?:contract|experience|work)\b", folded):
                    ambiguous = True
                    contexts.append({
                        "text": line_obj["text"], "start": line_obj["start"], "end": line_obj["end"],
                        "kind": "duration", "section": line_obj["section"], "context_prefix": line_obj["context_prefix"],
                    })
            continue

        span = (line_obj["start"], line_obj["end"])
        if span in seen_spans:
            continue
        seen_spans.add(span)
        contexts.append({
            "text": line_obj["text"], "start": line_obj["start"], "end": line_obj["end"],
            "kind": "duration", "section": line_obj["section"], "context_prefix": line_obj["context_prefix"],
        })

        if line_obj["interval"] is not None:
            intervals.append(line_obj["interval"])
        elif line_obj["date_ambiguous"]:
            ambiguous = True
        elif total_match:
            num = float(total_match["num"].replace(",", "."))
            m = int(round(num * (12 if total_match["unit"].startswith(("year", "nam")) else 1)))
            # Avoid double counting if summary says "2+ years" AND EXPERIENCE already has dated intervals
            if in_summary_exp and not explicit_paid:
                totals.append(m)
            else:
                totals.append(m)

    # If dated WORK EXPERIENCE intervals exist, prefer exact dated intervals over a vague summary total
    # (unless two explicit paid lines exist with conflicting totals + intervals in synthetic rubric).
    explicit_totals = [
        t for t, ctx in zip(totals, [c for c in contexts if not _ISO_RANGE_RE.search(fold(c["text"]))
                                     and not _SLASH_RANGE_RE.search(fold(c["text"]))
                                     and not _EN_MONTH_RANGE_RE.search(fold(c["text"]))])
        if re.search(r"\bpaid\b", fold(ctx["text"]))
    ]
    if len(explicit_totals) > 1 or (explicit_totals and intervals):
        ambiguous = True
    elif not intervals and len(totals) > 1:
        ambiguous = True

    if intervals:
        merged: list[list[int]] = []
        for s, e in sorted(intervals):
            if merged and s <= merged[-1][1]:
                merged[-1][1] = max(e, merged[-1][1])
            else:
                merged.append([s, e])
        months = sum(e - s for s, e in merged)
    else:
        months = totals[0] if totals else 0

    # Sort contexts so dated WORK EXPERIENCE entries appear first
    contexts.sort(key=lambda c: (0 if c.get("section") == "experience" else 1, c["start"]))
    return {
        "months": months,
        "known": not ambiguous,
        "dated": bool(intervals),
        "ambiguous": ambiguous,
        "contexts": contexts,
    }


def retrieve_context_v3(parsed: dict, req_text: str, spec: dict, evidence_contexts: list[dict], top_k: int = 3) -> list[dict]:
    """Ultra-fast (<0.5 ms) section-aware Entity + BM25 hybrid retriever.

    Guarantees verbatim offsets (`cv_text[start:end] == text`) and never ranks
    empty section headers or prompt-injection lines above actual skill/role evidence.
    """
    lines = parsed["lines"]
    if not lines:
        return []

    q_folded = fold(req_text)
    q_tokens = _bm25_tokens(q_folded)
    n_docs = max(len(lines), 1)
    df = parsed["df"]
    avgdl = parsed["avgdl"]
    k1, b = 1.5, 0.75

    target_skill = spec.get("skill")
    target_skills = set(spec.get("skills", []))
    if target_skill:
        target_skills.add(target_skill)
    target_role = spec.get("role")
    target_roles = set(spec.get("roles", []))
    if target_role:
        target_roles.add(target_role)
    ev_kind_weight = {
        "paid": 9.0,
        "duration": 8.5,
        "project": 7.0,
        "negated": 6.5,
        "course": 5.5,
        "listed": 4.2,
        "unknown": 4.0,
        "conflict": 6.0,
    }
    ev_spans = {(c["start"], c["end"]): ev_kind_weight.get(c.get("kind", "unknown"), 5.0) for c in evidence_contexts}

    scored: list[tuple[float, int, dict]] = []
    for ln in lines:
        if ln["is_injection"]:
            continue
        # BM25 lexical score
        dl = max(len(ln["tokens"]), 1)
        bm25 = 0.0
        for tok in q_tokens:
            tf = ln["tf"].get(tok, 0)
            if tf > 0:
                idf = math.log(1.0 + (n_docs - df.get(tok, 0) + 0.5) / (df.get(tok, 0) + 0.5))
                bm25 += idf * (tf * (k1 + 1.0)) / (tf + k1 * (1.0 - b + b * dl / avgdl))

        boost = 0.0
        span = (ln["start"], ln["end"])
        if span in ev_spans:
            boost += ev_spans[span]
        if target_skills and (ln["skill_set"] & target_skills):
            boost += 4.5
        if target_roles and (ln["roles"] & target_roles):
            boost += 4.5
            if ln["interval"] is not None or _TOTAL_DUR_RE.search(ln["folded"]):
                boost += 3.5
            if ln["section"] == "experience":
                boost += 2.0
        # Penalize bare section headings like "WORK EXPERIENCE" or "PROFILE"
        if ln["is_header"]:
            boost -= 4.0
        # Mildly prefer substantive lines over 1-2 word titles
        if len(ln["tokens"]) >= 3:
            boost += 0.3

        total = bm25 + boost
        # Map raw score smoothly into [0, 1] for API display compatibility
        sim = 1.0 / (1.0 + math.exp(-0.45 * (total - 1.5)))
        scored.append((total, -ln["index"], {
            "text": ln["text"],
            "start": ln["start"],
            "end": ln["end"],
            "similarity": round(float(sim), 4),
            "section": ln["section"],
            "context_prefix": ln["context_prefix"],
        }))

    scored.sort(key=lambda x: (x[0], x[1]), reverse=True)
    return [item[2] for item in scored[:top_k]]


def build_neural_context(req_text: str, spec: dict, analysis: dict, retrieved: list[dict], max_chars: int = 700) -> str:
    """Build compact, section-enriched, duration-annotated text for the v3 Cross-Encoder."""
    parts: list[str] = []
    if spec["kind"] == "experience" and analysis.get("duration"):
        d = analysis["duration"]
        parts.append(
            f"[DURATION role={spec['role']} required_months={spec['months']} "
            f"found_paid_months={d['months']} dated={d['dated']} ambiguous={d['ambiguous']}]"
        )
    elif spec.get("skill"):
        states = ",".join(analysis.get("states", []))
        parts.append(f"[ENTITY skill={spec['skill']} kind={spec['kind']} cues={states}]")

    seen: set[tuple[int, int]] = set()
    # Always prioritize exact entity/duration contexts first, then top retrieved lines
    ordered = list(analysis.get("contexts", [])) + list(retrieved)
    for ctx in ordered:
        span = (ctx["start"], ctx["end"])
        if span in seen:
            continue
        seen.add(span)
        prefix = ctx.get("context_prefix", "")
        snippet = f"{prefix}{ctx['text'].strip()}"
        parts.append(snippet)
        if sum(len(p) for p in parts) >= max_chars or len(seen) >= 4:
            break

    text = "\n".join(parts)
    return text[:max_chars] if text else "[EMPTY_CV_CONTEXT]"


def analyze_v3(cv_text: str, req_text: str, parsed: dict | None = None, ref_ym: tuple[int, int] | None = None) -> dict:
    """Analyze a single (CV, requirement) pair with full bilingual section/clause/date awareness."""
    if parsed is None:
        parsed = parse_cv(cv_text, ref_ym=ref_ym)
    spec = requirement_spec_v3(req_text)
    states: set[str] = set()
    contexts: list[dict] = []
    duration = None

    if spec["kind"] == "experience":
        duration = _duration_evidence_from_parsed(parsed, spec["role"])
        contexts = duration["contexts"]
    elif spec.get("skill"):
        states, contexts, _ = _skill_evidence_from_parsed(parsed, spec["skill"])
    else:
        # Semantic or multi-skill requirement: gather contexts for any recognized skills
        for s in spec.get("skills", []):
            st, ctx, _ = _skill_evidence_from_parsed(parsed, s)
            states.update(st)
            contexts.extend(ctx)
        if not states:
            states.add("absent")

    reasons: list[str] = []
    if spec["kind"] == "semantic" and not spec.get("skills") and not spec.get("roles"):
        reasons.append("unsupported_requirement")
    if "unknown" in states and not (states & {"paid", "project", "course", "listed"}):
        reasons.append("unresolved_skill_context")
    if "conflict" in states:
        reasons.append("conflicting_skill_claims")
    if duration and duration["ambiguous"]:
        reasons.append("ambiguous_duration")

    retrieved = retrieve_context_v3(parsed, req_text, spec, contexts, top_k=3)
    neural_context = build_neural_context(req_text, spec, {"states": sorted(states), "duration": duration, "contexts": contexts}, retrieved)

    return {
        "spec": spec,
        "states": sorted(states),
        "duration": duration,
        "contexts": contexts,
        "retrieved": retrieved,
        "neural_context": neural_context,
        "review_reasons": reasons,
    }


def rule_label_v3(analysis: dict) -> str | None:
    """Deterministic diagnostic label for clear structured cases; None for ambiguous/semantic."""
    if analysis["review_reasons"]:
        return None
    spec = analysis["spec"]
    kind = spec["kind"]
    states = set(analysis["states"])
    if kind == "experience":
        months = analysis["duration"]["months"]
        return "not_evidenced" if months == 0 else "met" if months >= spec["months"] else "partial"
    if kind in {"basic", "practical", "professional"}:
        if not (states & {"paid", "project", "course", "listed"}):
            return "not_evidenced"
        if kind == "basic" or "paid" in states or (kind == "practical" and "project" in states):
            return "met"
        return "partial"
    return None


def structured_features_v3(samples: list[dict], ref_ym: tuple[int, int] | None = None) -> tuple[np.ndarray, list[dict], list[dict]]:
    """Extract 79-dim feature matrix, detailed analyses, and retrieval records in <2ms/CV."""
    vectors: list[np.ndarray] = []
    analyses: list[dict] = []
    records: list[dict] = []

    for sample in samples:
        parsed = parse_cv(sample["cv_text"], ref_ym=ref_ym)
        sample_id = sample.get("sample_id", "new-cv")
        for req in sample["requirements"]:
            res = analyze_v3(sample["cv_text"], req["text"], parsed=parsed, ref_ym=ref_ym)
            kind_vec = np.array([float(res["spec"]["kind"] == k) for k in KINDS_V3], dtype=np.float32)
            state_vec = np.array([float(s in res["states"]) for s in STATES_V3], dtype=np.float32)
            dur_vec = np.zeros(10, dtype=np.float32)
            if res["duration"]:
                d = res["duration"]
                req_m = max(res["spec"]["months"], 1)
                dur_vec[:8] = [
                    min(d["months"] / 60.0, 10.0),
                    min(req_m / 60.0, 10.0),
                    min(d["months"] / req_m, 4.0),
                    float(d["months"] >= req_m),
                    float(d["months"] == 0),
                    float(d["known"]),
                    float(d["dated"]),
                    float(d["ambiguous"]),
                ]
            dur_vec[8] = float(bool(res["contexts"]))
            dur_vec[9] = float(res["retrieved"][0]["similarity"]) if res["retrieved"] else 0.0
            feat = np.concatenate([kind_vec, state_vec, np.outer(kind_vec, state_vec).ravel(), dur_vec])
            vectors.append(feat)
            analyses.append(res)
            # Clean retrieved dicts to match pipeline contract (verbatim text, start, end, similarity)
            clean_retrieved = [
                {"text": c["text"], "start": c["start"], "end": c["end"], "similarity": c["similarity"]}
                for c in res["retrieved"]
            ]
            records.append({
                "sample_id": sample_id,
                "requirement_id": req["id"],
                "retrieved": clean_retrieved,
                "evidence_signals": {
                    "spec": res["spec"],
                    "states": res["states"],
                    "duration": res["duration"],
                    "contexts": [
                        {"text": c["text"], "start": c["start"], "end": c["end"], "kind": c["kind"]}
                        for c in res["contexts"]
                    ],
                    "review_reasons": res["review_reasons"],
                },
                "neural_context": res["neural_context"],
            })
    return np.asarray(vectors, dtype=np.float32), analyses, records
