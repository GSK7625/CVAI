import type { ClientLoaderFunctionArgs, MetaFunction } from "react-router";
import { useParams } from "react-router";
import { requireRole } from "~/guards/requireRole";
import { ApplyFormView } from "~/features/candidate/components/apply/ApplyFormView";

export const meta: MetaFunction = () => [
  { title: "Ứng tuyển việc làm | FutureCV" },
  {
    name: "description",
    content:
      "Chọn CV PDF, đối chiếu mức độ phù hợp với yêu cầu công việc bằng AI và gửi hồ sơ ứng tuyển trên FutureCV.",
  },
];

export const clientLoader = ({ request }: ClientLoaderFunctionArgs) => {
  const url = new URL(request.url);
  const returnTo = `${url.pathname}${url.search}`;
  const { user } = requireRole(["candidate"], returnTo);
  return { user };
};

export default function ApplyFormPage() {
  const { jobId = "" } = useParams();
  return <ApplyFormView jobId={jobId} />;
}
