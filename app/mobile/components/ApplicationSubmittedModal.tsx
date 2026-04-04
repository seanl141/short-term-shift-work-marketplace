import { Ionicons } from "@expo/vector-icons";
import { Text, View } from "react-native";
import { AppNoticeModal, appNoticeModalStyles } from "./AppNoticeModal";

type Props = {
  visible: boolean;
  onDismiss: () => void;
};

/** Worker applied to a shift — matches AppNoticeModal success pattern (not system Alert). */
export function ApplicationSubmittedModal({ visible, onDismiss }: Props) {
  return (
    <AppNoticeModal visible={visible} onDismiss={onDismiss}>
      <View style={appNoticeModalStyles.iconWrapSuccess}>
        <Ionicons name="checkmark-circle" size={32} color="#16A34A" />
      </View>
      <Text style={appNoticeModalStyles.title}>Applied</Text>
      <Text
        style={[
          appNoticeModalStyles.body,
          appNoticeModalStyles.bodySpacingBeforeBtn,
        ]}
      >
        Your application has been submitted. The business will review it.
      </Text>
    </AppNoticeModal>
  );
}
