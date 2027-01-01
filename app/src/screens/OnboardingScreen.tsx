import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { Button, Input } from '../components/UI';
import { CustomModal } from '../components/CustomModal';
import { api } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { COLORS, SPACING, TYPOGRAPHY } from '../theme/tokens';

export function OnboardingScreen() {
  const refreshMe = useAuthStore((s) => s.refreshMe);
  const [city, setCity] = useState('');
  const [profession, setProfession] = useState('');
  const [experienceYears, setExperienceYears] = useState('');
  const [bio, setBio] = useState('');
  const [currentGoal, setCurrentGoal] = useState('');
  const [availability, setAvailability] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [skillsWantedText, setSkillsWantedText] = useState('');
  const [interestsText, setInterestsText] = useState('');
  const [topicsText, setTopicsText] = useState('');
  const [goalsText, setGoalsText] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [modalState, setModalState] = useState<{
    title: string;
    message: string;
    icon?: 'location-outline' | 'alert-circle-outline';
    destructive?: boolean;
  } | null>(null);

  const handleRequestLocation = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      setModalState({
        title: 'Location optional',
        message: 'You can enter your city manually anytime.',
        icon: 'alert-circle-outline',
      });
      return;
    }
    const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    setCoords({ lat: loc.coords.latitude, lng: loc.coords.longitude });
    setModalState({
      title: 'Approximate location saved',
      message: 'Your exact coordinates are never shown publicly.',
      icon: 'location-outline',
    });
  };

  const splitCsv = (val: string) =>
    val
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  const handleComplete = async () => {
    if (!city.trim() || !profession.trim()) {
      setModalState({
        title: 'Required fields',
        message: 'Please enter your city and profession.',
        icon: 'alert-circle-outline',
        destructive: true,
      });
      return;
    }
    setLoading(true);
    try {
      await api.post('/profiles/me/onboarding', {
        city: city.trim(),
        profession: profession.trim(),
        experienceYears: parseInt(experienceYears || '0', 10) || 0,
        bio: bio.trim(),
        currentGoal: currentGoal.trim() || undefined,
        availability: availability.trim() || undefined,
        skills: splitCsv(skillsText),
        skillsOffered: splitCsv(skillsText),
        skillsWanted: splitCsv(skillsWantedText),
        interests: splitCsv(interestsText),
        discussionTopics: splitCsv(topicsText),
        collaborationGoals: splitCsv(goalsText),
        ...(coords ? { latitudeApprox: coords.lat, longitudeApprox: coords.lng } : {}),
      });
      await refreshMe();
    } catch {
      setModalState({
        title: 'Error',
        message: 'Could not save profile. Please try again.',
        icon: 'alert-circle-outline',
        destructive: true,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Set up your Tea profile</Text>
      <Text style={styles.subtitle}>
        Help others understand what you build, explore, and want to discuss over a cup of tea.
      </Text>

      <Input label="City *" value={city} onChangeText={setCity} placeholder="Kathmandu" />
      <Input
        label="Profession / Role *"
        value={profession}
        onChangeText={setProfession}
        placeholder="Software Engineer & Indie Founder"
      />
      <Input
        label="Years of experience"
        value={experienceYears}
        onChangeText={setExperienceYears}
        keyboardType="number-pad"
      />
      <Input
        label="Short biography"
        value={bio}
        onChangeText={setBio}
        multiline
        placeholder="Building fintech tools for local merchants..."
      />
      <Input
        label="Current goal"
        value={currentGoal}
        onChangeText={setCurrentGoal}
        placeholder="e.g. Launch MVP in 6 weeks, find a design partner"
      />
      <Input
        label="Availability"
        value={availability}
        onChangeText={setAvailability}
        placeholder="e.g. Weekday mornings, Saturday afternoons"
      />
      <Input
        label="Skills offered (comma separated)"
        value={skillsText}
        onChangeText={setSkillsText}
        placeholder="TypeScript, Product Strategy, Fundraising"
      />
      <Input
        label="Skills wanted (comma separated)"
        value={skillsWantedText}
        onChangeText={setSkillsWantedText}
        placeholder="UI/UX Design, Growth, Backend"
      />
      <Input
        label="Interests (comma separated)"
        value={interestsText}
        onChangeText={setInterestsText}
        placeholder="Startups, SaaS, Clean Energy"
      />
      <Input
        label="Discussion topics (comma separated)"
        value={topicsText}
        onChangeText={setTopicsText}
        placeholder="Bootstrapping, AI infrastructure, GTM"
      />
      <Input
        label="Collaboration goals (comma separated)"
        value={goalsText}
        onChangeText={setGoalsText}
        placeholder="Co-founder search, Peer feedback, Angel advice"
      />

      <View style={styles.actions}>
        <Button
          title={coords ? 'Approximate location attached' : 'Use approximate location'}
          variant="outline"
          onPress={handleRequestLocation}
          style={{ marginBottom: SPACING.sm }}
        />
        <Button title="Complete setup" onPress={handleComplete} loading={loading} />
      </View>
    </ScrollView>

    <CustomModal
      visible={modalState !== null}
      title={modalState?.title || ''}
      message={modalState?.message || ''}
      icon={modalState?.icon || 'location-outline'}
      confirmText="Got it"
      cancelText={null}
      destructive={modalState?.destructive}
      onConfirm={() => setModalState(null)}
      onClose={() => setModalState(null)}
    />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.lg, paddingTop: SPACING.xl },
  title: { ...TYPOGRAPHY.h1, color: COLORS.dark },
  subtitle: { ...TYPOGRAPHY.body, color: COLORS.textSecondary, marginTop: 6, marginBottom: SPACING.lg },
  actions: { marginTop: SPACING.sm, marginBottom: SPACING.xl },
});
