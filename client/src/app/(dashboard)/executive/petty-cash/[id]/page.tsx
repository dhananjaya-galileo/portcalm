import PettyCashDetailPage from "@/components/modules/finance/petty-cash-detail-page";

type Props = {
  params: Promise<{ id: string }>;
};

export default async function ExecutivePettyCashDetail({ params }: Props) {
  const { id } = await params;
  return <PettyCashDetailPage id={id} basePath="/executive/petty-cash" />;
}
