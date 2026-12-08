import { Payer } from "@/components/payer";

export default async function PayerPage({
  params,
}: {
  params: Promise<{ payload: string }>;
}) {
  const { payload } = await params;
  return <Payer payload={payload} />;
}
