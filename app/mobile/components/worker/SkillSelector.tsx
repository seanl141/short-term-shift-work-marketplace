import { useDeferredValue, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  WORKER_SKILL_CATALOG,
  canonicalizeWorkerSkill,
  dedupeWorkerSkills,
  isKnownWorkerSkill,
  normalizeWorkerSkillValue,
} from "@/lib/shared";

const BLUE = "#1D4ED8";

interface SkillSelectorProps {
  selectedSkills: string[];
  onChange: (skills: string[]) => void;
}

export default function SkillSelector({
  selectedSkills,
  onChange,
}: SkillSelectorProps) {
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const trimmedQuery = deferredQuery.trim();
  const normalizedQuery = normalizeWorkerSkillValue(trimmedQuery);
  const normalizedSelected = new Set(
    selectedSkills.map((skill) => normalizeWorkerSkillValue(skill)),
  );

  const filteredCatalog = WORKER_SKILL_CATALOG.filter((skill) => {
    if (!normalizedQuery) {
      return true;
    }

    const normalizedSkill = normalizeWorkerSkillValue(skill);
    return normalizedSkill.includes(normalizedQuery);
  });

  const canAddCustomSkill =
    trimmedQuery.length >= 2 &&
    !isKnownWorkerSkill(trimmedQuery) &&
    !normalizedSelected.has(normalizedQuery);

  const toggleSkill = (skill: string) => {
    const canonical = canonicalizeWorkerSkill(skill);
    const normalized = normalizeWorkerSkillValue(canonical);

    if (normalizedSelected.has(normalized)) {
      onChange(
        selectedSkills.filter(
          (item) => normalizeWorkerSkillValue(item) !== normalized,
        ),
      );
      return;
    }

    onChange(dedupeWorkerSkills([...selectedSkills, canonical]));
  };

  const handleAddCustomSkill = () => {
    if (!canAddCustomSkill) {
      return;
    }

    onChange(dedupeWorkerSkills([...selectedSkills, trimmedQuery]));
    setQuery("");
  };

  return (
    <View>
      <Text style={styles.helper}>
        Search or tap to select multiple skills. Add a custom skill only when it
        is not already listed.
      </Text>

      <TextInput
        style={styles.searchInput}
        placeholder="Search skills or add your own"
        placeholderTextColor="#94A3B8"
        value={query}
        onChangeText={setQuery}
        cursorColor={BLUE}
        selectionColor={BLUE}
      />

      <View style={styles.selectedWrap}>
        {selectedSkills.length ? (
          selectedSkills.map((skill) => (
            <Pressable
              key={`selected-${normalizeWorkerSkillValue(skill)}`}
              style={({ pressed }) => [
                styles.selectedChip,
                pressed && { opacity: 0.92 },
              ]}
              onPress={() => toggleSkill(skill)}
            >
              <Text style={styles.selectedChipText}>{skill}  Remove</Text>
            </Pressable>
          ))
        ) : (
          <Text style={styles.emptyText}>
            No skills selected yet. Your chosen skills will appear here.
          </Text>
        )}
      </View>

      {canAddCustomSkill ? (
        <Pressable
          style={({ pressed }) => [
            styles.customSkillButton,
            pressed && { opacity: 0.95 },
          ]}
          onPress={handleAddCustomSkill}
        >
          <Text style={styles.customSkillButtonText}>
            Add custom skill: {canonicalizeWorkerSkill(trimmedQuery)}
          </Text>
        </Pressable>
      ) : null}

      <View style={styles.catalogWrap}>
        {filteredCatalog.map((skill) => {
          const selected = normalizedSelected.has(
            normalizeWorkerSkillValue(skill),
          );

          return (
            <Pressable
              key={skill}
              style={({ pressed }) => [
                styles.catalogChip,
                selected && styles.catalogChipSelected,
                pressed && { opacity: 0.92 },
              ]}
              onPress={() => toggleSkill(skill)}
            >
              <Text
                style={[
                  styles.catalogChipText,
                  selected && styles.catalogChipTextSelected,
                ]}
              >
                {skill}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {!filteredCatalog.length && !canAddCustomSkill ? (
        <Text style={styles.emptyText}>
          No predefined skills matched that search.
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  helper: {
    color: "#475569",
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 10,
  },
  searchInput: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: "#F8FAFC",
    color: "#0F172A",
    marginBottom: 12,
  },
  selectedWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 12,
  },
  selectedChip: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: "#DBEAFE",
    borderWidth: 1,
    borderColor: "#93C5FD",
  },
  selectedChipText: {
    color: "#1E3A8A",
    fontWeight: "800",
    fontSize: 12,
  },
  customSkillButton: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#BFDBFE",
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 12,
  },
  customSkillButtonText: {
    color: "#1D4ED8",
    fontWeight: "800",
  },
  catalogWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  catalogChip: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  catalogChipSelected: {
    backgroundColor: "#1D4ED8",
    borderColor: "#1D4ED8",
  },
  catalogChipText: {
    color: "#334155",
    fontWeight: "700",
    fontSize: 12,
  },
  catalogChipTextSelected: {
    color: "#FFFFFF",
  },
  emptyText: {
    color: "#64748B",
    fontSize: 13,
    lineHeight: 18,
  },
});
