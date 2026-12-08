import { ComingSoon } from "@/components/ComingSoon";

export default function VerifyPage() {
  return (
    <ComingSoon
      title="Verifier console"
      milestone={3}
      items={[
        "Review specialist license documents",
        "Check public medical registers",
        "Approve modalities, jurisdictions and license expiry onchain",
      ]}
    />
  );
}
