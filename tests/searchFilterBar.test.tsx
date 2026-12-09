import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { SearchFilterBar } from '@/components/ui/SearchFilterBar';

describe('SearchFilterBar Component', () => {
  it('renders search input and filter chips', async () => {
    const onSearchChangeMock = jest.fn();
    const onSelectFilterMock = jest.fn();

    const { getByPlaceholderText, getByText } = await render(
      <SearchFilterBar
        searchPlaceholder="Filter cases..."
        searchQuery=""
        onSearchChange={onSearchChangeMock}
        filters={['All Cases', 'High Priority', 'Archived']}
        activeFilterIndex={0}
        onSelectFilter={onSelectFilterMock}
      />
    );

    expect(getByPlaceholderText('Filter cases...')).toBeTruthy();
    expect(getByText('All Cases')).toBeTruthy();
    expect(getByText('High Priority')).toBeTruthy();

    fireEvent.press(getByText('High Priority'));
    expect(onSelectFilterMock).toHaveBeenCalledWith(1);
  });
});
