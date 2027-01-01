import { Redirect } from 'expo-router';
import { MaterialListPage } from '@/features/marketplace/MaterialListPage';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';

/** "Your list", while materials take enquiries. With ordering on there is a cart instead. */
export default function MaterialListRoute() {
  return MATERIALS_ORDERING ? <Redirect href="/materials" /> : <MaterialListPage />;
}
