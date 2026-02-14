import { useEffect, useState } from "react";
import { View, Text, ScrollView } from "react-native";
import { Calendar } from "react-native-calendars";
import { getShifts } from "@/api/shifts";

export default function CalendarScreen() {
  const [shifts, setShifts] = useState<any[]>([]);
  const [markedDates, setMarkedDates] = useState<any>({});
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      // For now, just fetch accepted shifts
      const data = await getShifts({ status: "accepted", limit: 50 });
      setShifts(data);

      const markings: any = {};

      data.forEach((shift: any) => {
        const date = shift.startTime.split("T")[0];

        markings[date] = {
          marked: true,
          dotColor: "#2E86DE",
        };
      });

      setMarkedDates(markings);
    })();
  }, []);

  const shiftsForSelectedDate = shifts.filter((shift) =>
    shift.startTime.startsWith(selectedDate || "")
  );

  return (
    <View style={{ flex: 1, padding: 16 }}>
      <Calendar
        markedDates={markedDates}
        onDayPress={(day) => setSelectedDate(day.dateString)}
      />

      {selectedDate && (
        <ScrollView style={{ marginTop: 20 }}>
          {shiftsForSelectedDate.map((shift) => (
            <View key={shift.id} style={{ marginBottom: 12 }}>
              <Text>{shift.title}</Text>
              <Text>{shift.location}</Text>
              <Text>€{shift.hourlyRate}/hr</Text>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}
