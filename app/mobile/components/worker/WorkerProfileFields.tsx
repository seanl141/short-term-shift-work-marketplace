import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import type { WorkerCvParsingStatus } from "@/lib/shared";
import SkillSelector from "./SkillSelector";
import { formatFileSize } from "../../lib/workerCv";

const BLUE = "#1D4ED8";

interface WorkerProfileFieldsProps {
  experienceSummary: string;
  onExperienceSummaryChange: (value: string) => void;
  selectedSkills: string[];
  onSelectedSkillsChange: (skills: string[]) => void;
  parsedSkills: string[];
  cvFileName?: string | null;
  cvContentType?: string | null;
  cvSizeBytes?: number | null;
  cvParsingStatus?: WorkerCvParsingStatus | null;
  cvParsingError?: string | null;
  cvStatusMessage?: string | null;
  cvBusy?: boolean;
  isOnboarding?: boolean;
  onSelectCv: () => void;
}

const statusLabelFor = (status?: WorkerCvParsingStatus | null) => {
  switch (status) {
    case "processing":
      return "Parsing CV";
    case "completed":
      return "Skills detected";
    case "uploaded":
      return "Uploaded";
    case "unsupported":
      return "Saved";
    case "failed":
      return "Needs attention";
    default:
      return null;
  }
};

export default function WorkerProfileFields({
  experienceSummary,
  onExperienceSummaryChange,
  selectedSkills,
  onSelectedSkillsChange,
  parsedSkills,
  cvFileName,
  cvContentType,
  cvSizeBytes,
  cvParsingStatus,
  cvParsingError,
  cvStatusMessage,
  cvBusy = false,
  isOnboarding = false,
  onSelectCv,
}: WorkerProfileFieldsProps) {
  const statusLabel = statusLabelFor(cvParsingStatus);
  const statusTone =
    cvParsingStatus === "failed"
      ? styles.statusBadgeError
      : cvParsingStatus === "completed"
        ? styles.statusBadgeSuccess
        : styles.statusBadgeNeutral;

  const messageTone =
    cvParsingStatus === "failed" ? styles.messageError : styles.messageInfo;

  const acceptedFormats = "PDF preferred. Images supported: JPG, PNG, WEBP, HEIC.";

  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>Experience summary</Text>
      <TextInput
        style={[styles.input, styles.textArea]}
        value={experienceSummary}
        onChangeText={onExperienceSummaryChange}
        placeholder="Tell businesses about your experience, availability, and strongest shift-work roles"
        placeholderTextColor="#94A3B8"
        multiline
        numberOfLines={4}
        cursorColor={BLUE}
        selectionColor={BLUE}
      />

      <View style={styles.cvCard}>
        <View style={styles.cvHeaderRow}>
          <View style={styles.cvTitleWrap}>
            <Text style={styles.cvTitle}>CV upload</Text>
            <Text style={styles.cvSubtitle}>
              {isOnboarding
                ? "Recommended: upload a CV to prefill your skills and strengthen your profile."
                : "Keep your CV up to date so employers can review it alongside your profile."}
            </Text>
          </View>

          {isOnboarding ? (
            <View style={styles.recommendedBadge}>
              <Text style={styles.recommendedBadgeText}>Recommended</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.cvMetaCard}>
          <Text style={styles.cvMetaTitle}>
            {cvFileName ? cvFileName : "No CV uploaded yet"}
          </Text>
          <Text style={styles.cvMetaText}>
            {[formatFileSize(cvSizeBytes), cvContentType]
              .filter(Boolean)
              .join("  •  ") || acceptedFormats}
          </Text>

          {statusLabel ? (
            <View style={[styles.statusBadge, statusTone]}>
              <Text
                style={[
                  styles.statusBadgeText,
                  cvParsingStatus === "completed" && styles.statusBadgeTextSuccess,
                  cvParsingStatus === "failed" && styles.statusBadgeTextError,
                ]}
              >
                {statusLabel}
              </Text>
            </View>
          ) : null}
        </View>

        <Pressable
          style={({ pressed }) => [
            styles.cvButton,
            pressed && { opacity: 0.95 },
            cvBusy && { opacity: 0.65 },
          ]}
          onPress={onSelectCv}
          disabled={cvBusy}
        >
          <Text style={styles.cvButtonText}>
            {cvBusy
              ? "Uploading CV..."
              : cvFileName
                ? "Replace CV"
                : "Upload CV"}
          </Text>
        </Pressable>

        <Text style={styles.cvFootnote}>
          {acceptedFormats} Max file size: 8 MB.
        </Text>

        {cvStatusMessage ? (
          <View style={[styles.messageBox, messageTone]}>
            <Text
              style={[
                styles.messageText,
                cvParsingStatus === "failed" && styles.messageTextError,
              ]}
            >
              {cvStatusMessage}
            </Text>
          </View>
        ) : null}

        {cvParsingError && cvStatusMessage !== cvParsingError ? (
          <View style={[styles.messageBox, messageTone]}>
            <Text
              style={[
                styles.messageText,
                cvParsingStatus === "failed" && styles.messageTextError,
              ]}
            >
              {cvParsingError}
            </Text>
          </View>
        ) : null}

        {parsedSkills.length ? (
          <Text style={styles.detectedHint}>
            We preselected {parsedSkills.length} skill
            {parsedSkills.length === 1 ? "" : "s"} from your CV below. Review and
            adjust anything before saving.
          </Text>
        ) : null}
      </View>

      <Text style={styles.label}>Skills</Text>
      <SkillSelector
        selectedSkills={selectedSkills}
        onChange={onSelectedSkillsChange}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 12,
  },
  label: {
    marginBottom: -4,
    color: "#334155",
    fontWeight: "800",
    fontSize: 13,
  },
  input: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: "#F8FAFC",
    color: "#0F172A",
  },
  textArea: {
    minHeight: 108,
    textAlignVertical: "top",
  },
  cvCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#DBEAFE",
    backgroundColor: "#F8FBFF",
    padding: 16,
    gap: 12,
  },
  cvHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
  },
  cvTitleWrap: {
    flex: 1,
    gap: 4,
  },
  cvTitle: {
    color: "#0F172A",
    fontSize: 17,
    fontWeight: "900",
  },
  cvSubtitle: {
    color: "#475569",
    fontSize: 13,
    lineHeight: 18,
  },
  recommendedBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#DBEAFE",
  },
  recommendedBadgeText: {
    color: "#1E3A8A",
    fontSize: 11,
    fontWeight: "900",
  },
  cvMetaCard: {
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 14,
    gap: 6,
  },
  cvMetaTitle: {
    color: "#0F172A",
    fontWeight: "800",
    fontSize: 14,
  },
  cvMetaText: {
    color: "#64748B",
    fontSize: 12,
    lineHeight: 17,
  },
  statusBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  statusBadgeNeutral: {
    backgroundColor: "#E2E8F0",
  },
  statusBadgeSuccess: {
    backgroundColor: "#DCFCE7",
  },
  statusBadgeError: {
    backgroundColor: "#FEE2E2",
  },
  statusBadgeText: {
    color: "#334155",
    fontWeight: "800",
    fontSize: 11,
  },
  statusBadgeTextSuccess: {
    color: "#166534",
  },
  statusBadgeTextError: {
    color: "#991B1B",
  },
  cvButton: {
    backgroundColor: BLUE,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: "center",
  },
  cvButtonText: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 15,
  },
  cvFootnote: {
    color: "#64748B",
    fontSize: 12,
    lineHeight: 17,
  },
  messageBox: {
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
  },
  messageInfo: {
    backgroundColor: "#EFF6FF",
    borderColor: "#BFDBFE",
  },
  messageError: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FECACA",
  },
  messageText: {
    color: "#1D4ED8",
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "700",
  },
  messageTextError: {
    color: "#B91C1C",
  },
  detectedHint: {
    color: "#1E40AF",
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "700",
  },
});
