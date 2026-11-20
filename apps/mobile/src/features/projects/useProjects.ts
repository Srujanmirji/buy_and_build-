import { useQuery } from '@tanstack/react-query';
import { searchProjects } from './projects.client';

export function useProjects(city: string, isEnabled: boolean) {
  return useQuery({
    queryKey: ['projects', city],
    queryFn: () => searchProjects(city),
    enabled: isEnabled,
  });
}
