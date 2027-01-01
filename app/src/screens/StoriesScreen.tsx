import React, { useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { CustomModal } from '../components/CustomModal';
import { Button, Input } from '../components/UI';
import { resolveMediaUrl, uploadMultipart } from '../services/api';
import { api } from '../services/api';
import { COLORS, RADIUS, SPACING, TYPOGRAPHY } from '../theme/tokens';

export function CreateStoryScreen({
  navigation,
}: {
  navigation: { goBack: () => void };
}) {
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');
  const [takeaways, setTakeaways] = useState('');
  const [lessons, setLessons] = useState('');
  const [outcome, setOutcome] = useState('');
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [loading, setLoading] = useState(false);
  const [modalState, setModalState] = useState<{
    title: string;
    message: string;
    icon: keyof typeof Ionicons.glyphMap;
    destructive?: boolean;
    success?: boolean;
  } | null>(null);

  const pickImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm.status !== 'granted') {
      setModalState({
        title: 'Permission needed',
        message: 'Allow photo library access to attach a photo to your Tea Story.',
        icon: 'images-outline',
      });
      return;
    }

    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (res.canceled || !res.assets[0]) return;

    const asset = res.assets[0];
    const normalizedMime =
      asset.mimeType === 'image/jpg' ? 'image/jpeg' : asset.mimeType || 'image/jpeg';
    const formData = new FormData();
    formData.append('file', {
      uri: asset.uri,
      name: asset.fileName || `story_${Date.now()}.jpg`,
      type: normalizedMime,
    } as unknown as Blob);

    setUploadingImage(true);
    try {
      const uploaded = await uploadMultipart('/uploads/image', formData);
      setImageUrls((prev) => [...prev, uploaded.url]);
    } catch (err: unknown) {
      const errObj = err as { message?: string };
      setModalState({
        title: 'Upload failed',
        message:
          errObj?.message ||
          'Could not upload this image. Please check your internet connection and try again.',
        icon: 'alert-circle-outline',
        destructive: true,
      });
    } finally {
      setUploadingImage(false);
    }
  };

  const handlePublish = async () => {
    if (uploadingImage) {
      setModalState({
        title: 'Photo still uploading',
        message: 'Please wait a moment for your photo to finish uploading.',
        icon: 'cloud-upload-outline',
      });
      return;
    }
    if (!title.trim() || !summary.trim() || !content.trim()) {
      setModalState({
        title: 'Missing fields',
        message: 'Title, summary, and story content are required.',
        icon: 'alert-circle-outline',
      });
      return;
    }
    setLoading(true);
    try {
      await api.post(
        '/stories',
        {
          title: title.trim(),
          summary: summary.trim(),
          content: content.trim(),
          keyTakeaways: takeaways
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          lessons: lessons.trim() || undefined,
          collaborationOutcome: outcome.trim() || undefined,
          visibility: 'PUBLIC',
          imageUrls,
        },
        { timeout: 30000 },
      );
      setModalState({
        title: 'Story Published',
        message: 'Your Tea Story is now live for the Cup of Tea community.',
        icon: 'checkmark-circle-outline',
        success: true,
      });
    } catch (err: unknown) {
      const errObj = err as {
        response?: {
          data?: {
            error?: { message?: string; details?: string[] };
            message?: string;
          };
        };
        message?: string;
      };
      const details = errObj?.response?.data?.error?.details;
      const serverMsg =
        (details && details.length > 0 ? details.join('\n') : null) ||
        errObj?.response?.data?.error?.message ||
        errObj?.response?.data?.message ||
        errObj?.message;
      setModalState({
        title: 'Publish failed',
        message: serverMsg || 'Could not publish your story right now. Please try again.',
        icon: 'alert-circle-outline',
        destructive: true,
      });
    } finally {
      setLoading(false);
    }
  };

  const closeModal = () => {
    const shouldGoBack = modalState?.success;
    setModalState(null);
    if (shouldGoBack) {
      navigation.goBack();
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView style={styles.container} contentContainerStyle={{ padding: SPACING.lg }}>
      <Text style={styles.heading}>Share a Tea Story</Text>
      <Text style={styles.sub}>Capture key takeaways and outcomes from your Tea meetup.</Text>

      <Input label="Title *" value={title} onChangeText={setTitle} />
      <Input label="Summary *" value={summary} onChangeText={setSummary} multiline />
      <Input label="Full Story *" value={content} onChangeText={setContent} multiline />
      <Input
        label="Key Takeaways (comma separated)"
        value={takeaways}
        onChangeText={setTakeaways}
      />
      <Input label="Lessons Learned" value={lessons} onChangeText={setLessons} multiline />
      <Input
        label="Collaboration Outcome"
        value={outcome}
        onChangeText={setOutcome}
        placeholder="Decided to co-build an MVP prototype"
      />

      <Button
        title={
          uploadingImage
            ? 'Uploading photo...'
            : `Attach Photo (${imageUrls.length} attached)`
        }
        variant="outline"
        loading={uploadingImage}
        onPress={pickImage}
        style={{ marginBottom: SPACING.md }}
      />

      {imageUrls.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.thumbRow}
        >
          {imageUrls.map((url, idx) => (
            <View key={`${url}-${idx}`} style={styles.thumbWrap}>
              <Image
                source={{ uri: resolveMediaUrl(url) || url }}
                style={styles.thumb}
                resizeMode="cover"
              />
              <TouchableOpacity
                onPress={() =>
                  setImageUrls((prev) => prev.filter((_, i) => i !== idx))
                }
                style={styles.removeThumbBtn}
              >
                <Ionicons name="close" size={13} color={COLORS.surface} />
              </TouchableOpacity>
            </View>
          ))}
        </ScrollView>
      ) : null}
      <Button title="Publish Tea Story" onPress={handlePublish} loading={loading} />
      </ScrollView>

      <CustomModal
        visible={modalState !== null}
        title={modalState?.title || ''}
        message={modalState?.message || ''}
        icon={modalState?.icon || 'information-circle-outline'}
        confirmText={modalState?.success ? 'Done' : 'Okay'}
        cancelText={null}
        destructive={modalState?.destructive}
        onConfirm={closeModal}
        onClose={closeModal}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  heading: { ...TYPOGRAPHY.h1, color: COLORS.dark },
  sub: { ...TYPOGRAPHY.body, color: COLORS.textSecondary, marginTop: 4, marginBottom: SPACING.lg },
  thumbRow: { gap: 10, paddingBottom: SPACING.md },
  thumbWrap: { position: 'relative' },
  thumb: {
    width: 76,
    height: 76,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.border,
  },
  removeThumbBtn: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.dark,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
