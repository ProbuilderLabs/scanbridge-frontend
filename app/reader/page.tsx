import { ComingSoon } from "@/components/ComingSoon";

export default function ReaderPage() {
  return (
    <ComingSoon
      standalone={false}
      title="Reader workstation"
      milestone={2}
      items={[
        "See cases offered to you for your specialties",
        "View studies in the DICOM viewer, or ECGs with calipers",
        "Write structured reports and flag critical findings",
        "Get paid in USDC the moment a report is accepted",
      ]}
    />
  );
}
