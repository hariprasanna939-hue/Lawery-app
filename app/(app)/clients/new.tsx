import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react-native';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { clientsService } from '@/services/clients.service';
import { colors, spacing, typography } from '@/theme';

export default function NewClientModal() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [clientType, setClientType] = useState('Individual');

  const createMutation = useMutation({
    mutationFn: () =>
      clientsService.createClient({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        clientType: clientType.trim(),
        status: 'Active',
      }),
    onSuccess: (newClient) => {
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
      Alert.alert(
        'Client Added',
        `${newClient.name} has been saved to your firm client directory.`,
        [{ text: 'OK', onPress: () => router.back() }]
      );
    },
    onError: (err: Error) => {
      Alert.alert('Unable to Add Client', err.message);
    },
  });

  const handleSave = async () => {
    if (!firstName.trim() || !lastName.trim() || !email.trim() || !phone.trim()) {
      Alert.alert('Required Fields', 'Please fill in all client details.');
      return;
    }

    try {
      const duplicate = await clientsService.findDuplicateClient(email.trim(), phone.trim());
      if (duplicate) {
        Alert.alert(
          'Existing Client Found',
          `${duplicate.name} (${duplicate.phone} / ${duplicate.email}) already exists in your directory.`,
          [
            { text: 'Edit Details', style: 'cancel' },
            {
              text: 'View Existing Client',
              onPress: () => router.replace(`/clients/${encodeURIComponent(duplicate.id)}`),
            },
          ]
        );
        return;
      }
    } catch {
      // Non-blocking lookup fallback
    }

    createMutation.mutate();
  };

  return (
    <ScreenContainer scrollable withTopInset={true}>
      <View style={styles.header}>
        <Text style={styles.title}>Add New Client</Text>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.closeButton}
          accessibilityLabel="Close modal"
        >
          <X size={20} color={colors.textPrimary} />
        </TouchableOpacity>
      </View>

      <Input
        label="First Name"
        placeholder="Enter first name"
        value={firstName}
        onChangeText={setFirstName}
      />
      <Input
        label="Last Name"
        placeholder="Enter last name"
        value={lastName}
        onChangeText={setLastName}
      />
      <Input
        label="Email Address"
        placeholder="name@firm.com"
        keyboardType="email-address"
        autoCapitalize="none"
        value={email}
        onChangeText={setEmail}
      />
      <Input
        label="Phone Number"
        placeholder="+1 (555) 000-0000"
        keyboardType="phone-pad"
        value={phone}
        onChangeText={setPhone}
      />
      <Input
        label="Client Type"
        placeholder="Individual / Corporate / Government"
        value={clientType}
        onChangeText={setClientType}
      />

      <Button
        title={createMutation.isPending ? 'Saving Client...' : 'Add Client to Directory'}
        variant="primary"
        size="lg"
        isLoading={createMutation.isPending}
        disabled={createMutation.isPending}
        onPress={handleSave}
        style={{ marginTop: spacing.md }}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    marginBottom: spacing.base,
  },
  title: {
    fontSize: typography.sizes.headingSm,
    fontWeight: typography.weights.bold,
    color: colors.textPrimary,
  },
  closeButton: {
    padding: spacing.xs,
  },
});
