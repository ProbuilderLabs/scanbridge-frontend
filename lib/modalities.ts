// Mirrors scanbridge-shared in scanbridge-contracts. Keep values identical.
export interface ModalityInfo {
  key: string;
  flag: number;
  label: string;
  specialist: string;
  phase: "mvp" | "phase2" | "phase3";
  /** What a facility can send, for modalities that are live. */
  inputs?: string;
}

export const MODALITIES: readonly ModalityInfo[] = [
  {
    key: "XRAY",
    flag: 1,
    label: "Chest and limb X-ray",
    specialist: "Radiologist",
    phase: "mvp",
    inputs: "DICOM, or a phone photo of the film",
  },
  {
    key: "ECG",
    flag: 2,
    label: "12 lead ECG",
    specialist: "Cardiologist",
    phase: "mvp",
    inputs: "Photo or scan of the paper strip, or PDF",
  },
  {
    key: "ULTRASOUND",
    flag: 4,
    label: "Ultrasound",
    specialist: "Radiologist or sonologist",
    phase: "phase2",
  },
  { key: "ECHO", flag: 8, label: "Echocardiogram", specialist: "Cardiologist", phase: "phase2" },
  { key: "CT", flag: 16, label: "CT", specialist: "Radiologist", phase: "phase3" },
  { key: "MRI", flag: 32, label: "MRI", specialist: "Radiologist", phase: "phase3" },
  {
    key: "MAMMOGRAM",
    flag: 64,
    label: "Mammogram",
    specialist: "Breast radiologist",
    phase: "phase3",
  },
  { key: "EEG", flag: 128, label: "EEG", specialist: "Neurologist", phase: "phase3" },
];

export const PHASE_LABEL: Record<ModalityInfo["phase"], string> = {
  mvp: "Live now",
  phase2: "Next",
  phase3: "Later",
};
