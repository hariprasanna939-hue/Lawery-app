import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

describe('ConfirmDialog Component', () => {
  it('renders title and message when visible', async () => {
    const onConfirmMock = jest.fn();
    const onCancelMock = jest.fn();

    const { getByText } = await render(
      <ConfirmDialog
        visible={true}
        title="Delete Proceeding"
        message="Are you sure you want to remove this case?"
        confirmText="Yes, Delete"
        cancelText="Cancel"
        onConfirm={onConfirmMock}
        onCancel={onCancelMock}
      />
    );

    expect(getByText('Delete Proceeding')).toBeTruthy();
    expect(getByText('Are you sure you want to remove this case?')).toBeTruthy();
    expect(getByText('Yes, Delete')).toBeTruthy();
    expect(getByText('Cancel')).toBeTruthy();

    fireEvent.press(getByText('Yes, Delete'));
    expect(onConfirmMock).toHaveBeenCalledTimes(1);

    fireEvent.press(getByText('Cancel'));
    expect(onCancelMock).toHaveBeenCalledTimes(1);
  });
});
