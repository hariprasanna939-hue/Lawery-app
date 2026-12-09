import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { Button } from '@/components/ui/Button';
import { AppCard } from '@/components/ui/AppCard';
import { StatusBadge } from '@/components/ui/StatusBadge';

describe('Shared UI Components', () => {
  describe('Button', () => {
    it('renders title and handles press events', async () => {
      const onPressMock = jest.fn();
      const { getByText } = await render(
        <Button title="Sign in to Workspace" onPress={onPressMock} />
      );

      const button = getByText('Sign in to Workspace');
      expect(button).toBeTruthy();

      fireEvent.press(button);
      expect(onPressMock).toHaveBeenCalledTimes(1);
    });

    it('renders disabled state correctly', async () => {
      const onPressMock = jest.fn();
      const { getByRole } = await render(
        <Button title="Disabled Button" disabled onPress={onPressMock} />
      );

      const button = getByRole('button');
      fireEvent.press(button);
      expect(onPressMock).not.toHaveBeenCalled();
    });
  });

  describe('AppCard', () => {
    it('renders title and subtitle', async () => {
      const { getByText } = await render(
        <AppCard title="Practice Overview" subtitle="Key metrics" />
      );

      expect(getByText('Practice Overview')).toBeTruthy();
      expect(getByText('Key metrics')).toBeTruthy();
    });
  });

  describe('StatusBadge', () => {
    it('renders active status badge with label', async () => {
      const { getByText } = await render(
        <StatusBadge label="Active" variant="active" />
      );

      expect(getByText('Active')).toBeTruthy();
    });

    it('renders urgent status badge with label', async () => {
      const { getByText } = await render(
        <StatusBadge label="Urgent" variant="urgent" />
      );

      expect(getByText('Urgent')).toBeTruthy();
    });
  });
});
