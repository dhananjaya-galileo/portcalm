import DivisionsPage from "@/components/modules/finance/division";

export default function Page() {
  return (
    <DivisionsPage
      basePath="/client-service/divisions"
      createPath="/client-service/divisions/create"
    />
  );
}
