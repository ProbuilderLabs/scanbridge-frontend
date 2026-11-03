import { ComingSoon } from "@/components/ComingSoon";

export default function FacilityPage() {
  return (
    <ComingSoon
      standalone={false}
      title="Facility portal"
      milestone={2}
      items={[
        "Upload X-rays and ECGs, with patient details removed in the browser",
        "Follow each case and its deadlines",
        "Read and print signed specialist reports",
        "Set the daily budget your agent may spend and top up in USDC",
      ]}
    />
  );
}
