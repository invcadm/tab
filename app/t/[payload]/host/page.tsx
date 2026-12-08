import { Host } from "@/components/host";

export default async function HostPage({
  params,
}: {
  params: Promise<{ payload: string }>;
}) {
  const { payload } = await params;
  return <Host payload={payload} />;
}
