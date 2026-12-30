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
  const [city, setCity] = useState('Kathmandu');
  const [profession, setProfession] = useState('Founder & Product Engineer');
  const [experienceYears, setExperienceYears] = useState('4');
  const [bio, setBio] = useState(
    'Building developer tools and fintech products in Nepal. Always up for a cup of chiya.',
  );
  const [skillsText, setSkillsText] = useState('TypeScript, React Native, Product Strategy');
  const [interestsText, setInterestsText] = useState('Startups, FinTech, SaaS');
  const [topicsText, setTopicsText] = useState('Bootstrapping, GTM, Angel Investing');
  const [goalsText, setGoalsText] = useState('Co-founder networking, Peer feedback');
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
        skills: splitCsv(skillsText),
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
      <Text style={styles.title}>Set up your Chiya profile</Text>
      <Text style={styles.subtitle}>
        Help others understand what you build, explore, and want to discuss over a cup of chiya.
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
        label="Skills (comma separated)"
        value={skillsText}
        onChangeText={setSkillsText}
        placeholder="TypeScript, Product Strategy, Fundraising"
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
