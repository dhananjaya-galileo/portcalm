import PettyCashDetailPage from "@/components/modules/finance/petty-cash-detail-page";

type Props = {
  params: Promise<{ id: string }>;
};

export default async function PettyCashDetail({ params }: Props) {
  const { id } = await params;
  return <PettyCashDetailPage id={id} />;
}