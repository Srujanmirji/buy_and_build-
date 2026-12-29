import { expect, test, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ProjectMediaManager } from '../components/projects/ProjectMediaManager';

test("a failed photo's reason stays: no later photo is sent to write over it", async () => {
  const onUpload = vi
    .fn()
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error('That file is not an image.'))
    .mockResolvedValue(undefined);
  render(
    <ProjectMediaManager media={[]} isLocked={false} onUpload={onUpload} onRemove={vi.fn()} />,
  );
  const photo = (name: string) => new File(['x'], name, { type: 'image/jpeg' });

  fireEvent.change(screen.getByLabelText('Add photos'), {
    target: { files: [photo('a.jpg'), photo('b.jpg'), photo('c.jpg')] },
  });

  expect(await screen.findByText('That file is not an image.')).toHaveAttribute('role', 'status');
  expect(onUpload).toHaveBeenCalledTimes(2);
});
