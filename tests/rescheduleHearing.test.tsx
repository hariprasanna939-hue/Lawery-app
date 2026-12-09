import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { formatReadableDate } from '@/utils/date';
import { DatePickerField } from '@/components/ui/DatePickerField';
import { IPhoneTimeWheelPicker, formatDisplayTime } from '@/components/ui/IPhoneTimeWheelPicker';

describe('Reschedule Hearing Component Suite', () => {
  describe('Date Parsing & Readable Formatting', () => {
    it('formats ISO dates into readable "DD Month YYYY" format', () => {
      expect(formatReadableDate('2026-11-30')).toBe('30 November 2026');
      expect(formatReadableDate('2027-01-15')).toBe('15 January 2027');
      expect(formatReadableDate('2026-08-05')).toBe('5 August 2026');
    });

    it('formats JavaScript Date instances accurately', () => {
      const d = new Date(2026, 10, 30); // 30 November 2026
      expect(formatReadableDate(d)).toBe('30 November 2026');
    });

    it('handles legacy date formats gracefully', () => {
      expect(formatReadableDate('Nov 30, 2026')).toBe('30 November 2026');
      expect(formatReadableDate('30 Nov 2026')).toBe('30 November 2026');
    });

    it('returns empty string for null, undefined, or empty values', () => {
      expect(formatReadableDate(null)).toBe('');
      expect(formatReadableDate(undefined)).toBe('');
      expect(formatReadableDate('')).toBe('');
      expect(formatReadableDate('None')).toBe('');
    });
  });

  describe('DatePickerField Component', () => {
    it('renders the label and displays the selected date in readable format', async () => {
      const { getByText } = await render(
        <DatePickerField
          label="Hearing Date"
          value="2026-11-30"
          onChange={jest.fn()}
        />
      );

      expect(getByText('Hearing Date')).toBeTruthy();
      expect(getByText('30 November 2026')).toBeTruthy();
      expect(getByText('Tap to change scheduled date')).toBeTruthy();
    });

    it('displays placeholder when no date is selected', async () => {
      const { getByText } = await render(
        <DatePickerField
          label="Hearing Date"
          value=""
          onChange={jest.fn()}
        />
      );

      expect(getByText('Select hearing date...')).toBeTruthy();
    });

    it('displays error message when error prop is provided', async () => {
      const { getByText } = await render(
        <DatePickerField
          label="Hearing Date"
          value=""
          onChange={jest.fn()}
          error="Please select a valid hearing date."
        />
      );

      expect(getByText('Please select a valid hearing date.')).toBeTruthy();
    });
  });

  describe('IPhoneTimeWheelPicker Bottom-Sheet Component', () => {
    it('renders compact field matching DatePickerField styling', async () => {
      const { getByText } = await render(
        <IPhoneTimeWheelPicker
          label="Hearing Time"
          value="10:30 AM"
          onChange={jest.fn()}
        />
      );

      expect(getByText('Hearing Time')).toBeTruthy();
      expect(getByText('10:30 AM')).toBeTruthy();
      expect(getByText('Tap to change scheduled time')).toBeTruthy();
    });

    it('displays placeholder when no time is selected', async () => {
      const { getByText } = await render(
        <IPhoneTimeWheelPicker
          label="Hearing Time"
          value=""
          onChange={jest.fn()}
        />
      );

      expect(getByText('Select hearing time...')).toBeTruthy();
    });

    it('opens native bottom sheet on tap and displays Select Hearing Time with Cancel and Done', async () => {
      const { findByText, getByText, getByTestId } = await render(
        <IPhoneTimeWheelPicker
          label="Hearing Time"
          value="10:30 AM"
          onChange={jest.fn()}
          showPresets
        />
      );

      fireEvent.press(getByTestId('time-picker-field'));

      // Bottom sheet is now open
      expect(await findByText('Select Hearing Time')).toBeTruthy();
      expect(getByText('Cancel')).toBeTruthy();
      expect(getByText('Done')).toBeTruthy();

      // Quick presets are visible inside the bottom sheet
      expect(getByText('10:00 AM')).toBeTruthy();
      expect(getByText('11:30 AM')).toBeTruthy();
      expect(getByText('02:00 PM')).toBeTruthy();
      expect(getByText('03:30 PM')).toBeTruthy();
    });

    it('commits chosen preset time when Done is tapped', async () => {
      const mockOnChange = jest.fn();
      const { findByText, getByText, getByTestId } = await render(
        <IPhoneTimeWheelPicker
          label="Hearing Time"
          value="10:00 AM"
          onChange={mockOnChange}
          showPresets
        />
      );

      // Open bottom sheet
      fireEvent.press(getByTestId('time-picker-field'));

      // Select preset
      const presetOption = await findByText('02:00 PM');
      fireEvent.press(presetOption);

      // Await state update to reflect on preview
      await waitFor(() => {
        expect(getByTestId('live-preview-time').props.children).toBe('02:00 PM');
      });

      // Press Done
      fireEvent.press(getByText('Done'));

      expect(mockOnChange).toHaveBeenCalledWith('02:00 PM');
    });

    it('discards temporary selection when Cancel is tapped', async () => {
      const mockOnChange = jest.fn();
      const { findByText, getByText, getByTestId } = await render(
        <IPhoneTimeWheelPicker
          label="Hearing Time"
          value="10:00 AM"
          onChange={mockOnChange}
          showPresets
        />
      );

      // Open bottom sheet
      fireEvent.press(getByTestId('time-picker-field'));

      // Select preset
      const presetOption = await findByText('02:00 PM');
      fireEvent.press(presetOption);

      // Wait for state update to settle
      await waitFor(() => {
        expect(getByTestId('live-preview-time').props.children).toBe('02:00 PM');
      });

      // Press Cancel
      fireEvent.press(getByText('Cancel'));

      expect(mockOnChange).not.toHaveBeenCalled();
    });

    it('handles 24-hour formatted time values correctly', async () => {
      const { getByText } = await render(
        <IPhoneTimeWheelPicker
          label="Hearing Time"
          value="14:45"
          onChange={jest.fn()}
        />
      );

      // 14:45 should display as 02:45 PM in the compact field
      expect(getByText('02:45 PM')).toBeTruthy();
    });

    it('formats display time helper correctly', () => {
      expect(formatDisplayTime('10:30 AM')).toBe('10:30 AM');
      expect(formatDisplayTime('14:30')).toBe('02:30 PM');
      expect(formatDisplayTime('09:15')).toBe('09:15 AM');
      expect(formatDisplayTime('')).toBe('');
    });
  });
});
