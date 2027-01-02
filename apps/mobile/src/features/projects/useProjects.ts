import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import {
  getPublicProject,
  listMyProjects,
  searchProjectPage,
  searchProjects,
} from './projects.client';
import { mergeProjectPages, type ProjectFilters } from './projectSearch';

export function useProjects(city: string, isEnabled: boolean) {
  return useQuery({
    queryKey: ['projects', city],
    queryFn: ({ signal }) => searchProjects(city, signal),
    enabled: isEnabled,
  });
}

/** The all-projects list a page at a time; `data` is every loaded page as one list. */
export function useProjectPages(filters: ProjectFilters, isEnabled: boolean) {
  return useInfiniteQuery({
    queryKey: ['projects', 'pages', filters],
    queryFn: ({ pageParam, signal }) => searchProjectPage(filters, pageParam, signal),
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

/** To know a builder's own project: the public page never says whose it is. */
export function useMyProjects(userId: string | null) {
  return useQuery({
    queryKey: ['my-projects', userId],
    queryFn: listMyProjects,
    enabled: userId !== null,
  });
}
