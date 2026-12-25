import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';
import {
  getPublicProject,
  searchProjectPage,
  searchProjects,
  sendProjectEnquiry,
} from './projects.client';
import { mergeProjectPages, type ProjectFilters } from './projectSearch';

export function useProjects(city: string, isEnabled: boolean) {
  return useQuery({
    queryKey: ['projects', city],
    queryFn: () => searchProjects(city),
    enabled: isEnabled,
  });
}

/** The all-projects list a page at a time; `data` is every loaded page as one list. */
export function useProjectPages(filters: ProjectFilters, isEnabled: boolean) {
  return useInfiniteQuery({
    queryKey: ['projects', 'pages', filters],
    queryFn: ({ pageParam }) => searchProjectPage(filters, pageParam),
    initialPageParam: 0,
    getNextPageParam: (_last, pages) => mergeProjectPages(pages).nextOffset ?? undefined,
    select: (data) => mergeProjectPages(data.pages),
    enabled: isEnabled,
  });
}

export function useProject(projectCode: string) {
  return useQuery({
    queryKey: ['project', projectCode],
    queryFn: () => getPublicProject(projectCode),
    enabled: projectCode !== '',
  });
}

export function useSendProjectEnquiry() {
  return useMutation({
    mutationFn: ({ projectCode, message }: { projectCode: string; message: string }) =>
      sendProjectEnquiry(projectCode, message),
  });
}
