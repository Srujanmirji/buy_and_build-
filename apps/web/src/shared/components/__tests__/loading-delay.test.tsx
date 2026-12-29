import { describe, expect, test } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Skeleton } from '@buybuild/ui/Skeleton';
import { LoadingFallback } from '../LoadingFallback';

describe('loading states appear only for a wait people can feel', () => {
  test('the skeleton and the page fallback both fade in late', () => {
    render(
      <>
        <Skeleton data-testid="bone" />
        <LoadingFallback />
      </>,
    );
    expect(screen.getByTestId('bone')).toHaveClass('appear-late', 'animate-pulse');
    expect(screen.getByRole('status')).toHaveClass('appear-late');
  });
});
