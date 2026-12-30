import PcecBatchDetailsPage from "@/components/modules/visa/shared/details/PcecBatchDetailsPage";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <PcecBatchDetailsPage
      id={id}
      backHref="/executive/pcec-renewal"
    />
  );
}
