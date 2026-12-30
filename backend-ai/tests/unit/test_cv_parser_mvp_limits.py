"""Unit tests covering MVP PDF DoS and parser safety limits."""

import fitz
import pytest

from app.core.config import Settings
from app.core.exceptions import (
    DocumentPageLimitExceededError,
    DocumentParsingError,
    DocumentSizeLimitExceededError,
)
from app.infrastructure.documents.pdf_parser import PyMuPdfDocumentParser


def _build_pdf(pages: int = 1, text: str = "MVP CV text", password: str | None = None) -> bytes:
    """Build an in-memory PDF document with optional password encryption."""
    doc = fitz.open()
    for _ in range(pages):
        page = doc.new_page()
        if text:
            page.insert_text((50, 50), text)
    if password:
        data = doc.tobytes(
            encryption=fitz.PDF_ENCRYPT_AES_256,
            owner_pw=password,
            user_pw=password,
        )
    else:
        data = doc.tobytes()
    doc.close()
    return data


def test_empty_bytes_are_rejected():
    parser = PyMuPdfDocumentParser(settings=Settings())
    with pytest.raises(DocumentParsingError) as exc_info:
        parser._sync_parse(b"")
    assert exc_info.value.error_code == "INVALID_DOCUMENT"


def test_payload_exceeding_5mb_mvp_limit_is_rejected():
    parser = PyMuPdfDocumentParser(settings=Settings(MAX_UPLOAD_SIZE_BYTES=5 * 1024 * 1024))
    oversized = b"%PDF-1.4\n" + (b"0" * ((5 * 1024 * 1024) + 1))
    with pytest.raises(DocumentSizeLimitExceededError) as exc_info:
        parser._sync_parse(oversized)
    assert exc_info.value.status_code == 413


def test_pdf_exceeding_50_pages_mvp_limit_is_rejected():
    parser = PyMuPdfDocumentParser(settings=Settings(MAX_PDF_PAGES=50))
    fifty_one_pages = _build_pdf(pages=51, text="Page line")
    with pytest.raises(DocumentPageLimitExceededError) as exc_info:
        parser._sync_parse(fifty_one_pages)
    assert exc_info.value.status_code == 422


def test_corrupt_pdf_with_valid_magic_prefix_is_rejected():
    parser = PyMuPdfDocumentParser(settings=Settings())
    with pytest.raises(DocumentParsingError) as exc_info:
        parser._sync_parse(b"%PDF-1.4\ncorrupted-binary-stream")
    assert exc_info.value.error_code == "INVALID_DOCUMENT"


def test_encrypted_pdf_is_rejected():
    parser = PyMuPdfDocumentParser(settings=Settings())
    locked = _build_pdf(pages=1, text="Private CV", password="secret")  # noqa: S106
    with pytest.raises(DocumentParsingError) as exc_info:
        parser._sync_parse(locked)
    assert exc_info.value.error_code == "INVALID_DOCUMENT"
    assert exc_info.value.details["reason"] == "encrypted_pdf"


def test_non_pdf_docx_magic_bytes_are_rejected():
    parser = PyMuPdfDocumentParser(settings=Settings())
    with pytest.raises(DocumentParsingError) as exc_info:
        parser._sync_parse(b"PK\x03\x04fake-docx-archive")
    assert exc_info.value.details["reason"] == "invalid_magic_bytes"


def test_text_exceeding_30000_chars_mvp_limit_is_rejected():
    parser = PyMuPdfDocumentParser(settings=Settings(MAX_EXTRACTED_TEXT_CHARS=30_000, MAX_PDF_PAGES=50))
    # Insert wrapped textbox lines so PyMuPDF preserves >30,000 extractable characters
    doc = fitz.open()
    block = ("A" * 70 + "\n") * 55  # ~3905 chars per page
    for _ in range(10):
        page = doc.new_page()
        page.insert_textbox(fitz.Rect(20, 20, 580, 820), block, fontsize=8)
    heavy_pdf = doc.tobytes()
    doc.close()

    with pytest.raises(DocumentParsingError) as exc_info:
        parser._sync_parse(heavy_pdf)
    assert exc_info.value.details["reason"] == "text_limit_exceeded"
