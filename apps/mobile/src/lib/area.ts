import { formatArea as shared } from '@buybuild/utils/formatters';

/** "1,450 sq ft", as the boards write it. The website shares the "sq.ft" of `packages/utils`. */
export const formatArea = (sqft: number): string => shared(sqft).replace('sq.ft', 'sq ft');
