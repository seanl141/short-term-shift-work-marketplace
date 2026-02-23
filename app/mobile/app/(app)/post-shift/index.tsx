import { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  Platform,
  Pressable,
  StyleSheet,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import DateTimePicker from "@react-native-community/datetimepicker";
import { createShift } from "../../../api/shifts";
import { CreateShiftInput } from "@shiftmarketplace/shared";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

export default function PostShiftScreen() {
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    title: "",
    description: "",
    location: "",
    hourlyRate: "",
    requiredSkills: "",
  });

  const [startTime, setStartTime] = useState<Date>(new Date());
  const [endTime, setEndTime] = useState<Date>(new Date());
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);
  const [startPickerMode, setStartPickerMode] = useState<"date" | "time">(
    "date",
  );
  const [endPickerMode, setEndPickerMode] = useState<"date" | "time">("date");

  const formatDisplay = (date: Date) =>
    date.toLocaleString("en-IE", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  const handleSubmit = async () => {
    if (!form.title || !form.location || !form.hourlyRate) {
      Alert.alert("Missing Fields", "Please fill in all required fields.");
      return;
    }

    if (endTime <= startTime) {
      Alert.alert("Invalid Times", "End time must be after start time.");
      return;
    }

    setLoading(true);
    try {
      const payload: CreateShiftInput = {
        ...form,
        hourlyRate: parseFloat(form.hourlyRate),
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
        requiredSkills: form.requiredSkills
          ? form.requiredSkills.split(",").map((s) => s.trim())
          : [],
      };

      await createShift(payload);
      Alert.alert("Success", "Shift posted successfully!");
      router.back();
    } catch (error: any) {
      Alert.alert("Error", error.message || "Failed to post shift.");
    } finally {
      setLoading(false);
    }
  };

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(app)/home");
  };

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 24, gap: 16 }}>
        <View style={styles.headerTextBlock}>
          <Text style={{ fontSize: 24, fontWeight: "bold" }}>Post a Shift</Text>
          <Pressable
            onPress={goBack}
            hitSlop={10}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons name="chevron-back" size={26} color="#000000" />
            <Text style={styles.backButtonText}>Back</Text>
          </Pressable>
        </View>
        <TextInput
          placeholder="Job Title *"
          value={form.title}
          onChangeText={(v) => setForm({ ...form, title: v })}
          style={inputStyle}
        />
        <TextInput
          placeholder="Location *"
          value={form.location}
          onChangeText={(v) => setForm({ ...form, location: v })}
          style={inputStyle}
        />
        <TextInput
          placeholder="Hourly Rate (€) *"
          value={form.hourlyRate}
          onChangeText={(v) => setForm({ ...form, hourlyRate: v })}
          keyboardType="numeric"
          style={inputStyle}
        />

        {/* Start Time */}
        <Text style={{ fontWeight: "600" }}>Start Time *</Text>
        <TouchableOpacity
          onPress={() => {
            setShowStartPicker(true);
            setStartPickerMode("date");
          }}
          style={inputStyle}
        >
          <Text>{formatDisplay(startTime)}</Text>
        </TouchableOpacity>
        {showStartPicker && (
          <DateTimePicker
            value={startTime}
            mode={startPickerMode}
            display={Platform.OS === "ios" ? "spinner" : "default"}
            onChange={(event, date) => {
              if (event.type === "dismissed") {
                setShowStartPicker(false);
                return;
              }
              if (date) {
                if (startPickerMode === "date") {
                  setStartTime(date);
                  setStartPickerMode("time"); // move to time after date selected
                } else {
                  setStartTime(date);
                  setShowStartPicker(false);
                }
              }
            }}
          />
        )}

        {/* End Time */}
        <Text style={{ fontWeight: "600" }}>End Time *</Text>
        <TouchableOpacity
          onPress={() => {
            setShowEndPicker(true);
            setEndPickerMode("date");
          }}
          style={inputStyle}
        >
          <Text>{formatDisplay(endTime)}</Text>
        </TouchableOpacity>
        {showEndPicker && (
          <DateTimePicker
            value={endTime}
            mode={endPickerMode}
            display={Platform.OS === "ios" ? "spinner" : "default"}
            onChange={(event, date) => {
              if (event.type === "dismissed") {
                setShowEndPicker(false);
                return;
              }
              if (date) {
                if (endPickerMode === "date") {
                  setEndTime(date);
                  setEndPickerMode("time");
                } else {
                  setEndTime(date);
                  setShowEndPicker(false);
                }
              }
            }}
          />
        )}

        <TextInput
          placeholder="Description"
          value={form.description}
          onChangeText={(v) => setForm({ ...form, description: v })}
          multiline
          numberOfLines={3}
          style={[inputStyle, { height: 80 }]}
        />
        <TextInput
          placeholder="Required Skills (comma separated)"
          value={form.requiredSkills}
          onChangeText={(v) => setForm({ ...form, requiredSkills: v })}
          style={inputStyle}
        />

        <TouchableOpacity
          onPress={handleSubmit}
          disabled={loading}
          style={{
            backgroundColor: loading ? "#aaa" : "#0f766e",
            padding: 16,
            borderRadius: 8,
            alignItems: "center",
            marginBottom: 40,
          }}
        >
          <Text style={{ color: "white", fontWeight: "bold" }}>
            {loading ? "Posting..." : "Post Shift"}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const inputStyle = {
  borderWidth: 1,
  borderColor: "#ddd",
  borderRadius: 8,
  padding: 12,
  fontSize: 16,
};

const styles = StyleSheet.create({
  backButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
  },
  backButtonText: {
    color: "#000000",
    fontSize: 12,
    marginTop: -2,
  },
  headerTextBlock: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
});
