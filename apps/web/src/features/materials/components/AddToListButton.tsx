import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ENQUIRY_LIST } from '../../../shared/lib/browser-lists';
import { addToEnquiryList, useEnquiryList } from '../enquiry-list';

export const LIST_PATH = '/materials/list';

const REFUSALS = {
  full: `Your list is full. It holds ${ENQUIRY_LIST.max} products.`,
  blocked: 'Your browser will not let this page keep a list.',
};

interface AddToListButtonProps {
  skuCode: string;
  name: string;
  /** On a shop's own page: the list starts with that shop ticked. */
  sellerId?: string;
  /** Looks, from the place it sits in; the same for the button and the link it becomes. */
  className: string;
}

/** "Add to list", which becomes "See your list". Taking off happens on the list. */
export function AddToListButton({ skuCode, name, sellerId, className }: AddToListButtonProps) {
  const isListed = useEnquiryList()?.some((item) => item.skuCode === skuCode) ?? false;
  const [added, setAdded] = useState(false);
  const [refusal, setRefusal] = useState('');
  const link = useRef<HTMLAnchorElement>(null);

  // The button that was pressed is gone: the keyboard moves to what replaced it.
  useEffect(() => {
    if (added && isListed) link.current?.focus();
  }, [added, isListed]);

  const add = () => {
    const outcome = addToEnquiryList(skuCode, sellerId);
    setAdded(outcome === 'added');
    setRefusal(outcome === 'added' ? '' : REFUSALS[outcome]);
  };

  return (
    <>
      {isListed ? (
        <Link
          ref={link}
          to={LIST_PATH}
          aria-label={`See your list, ${name} is on it`}
          className={`${className} no-underline`}
        >
          See your list
        </Link>
      ) : (
        <button
          type="button"
          onClick={add}
          aria-label={`Add ${name} to your list`}
          className={`${className} cursor-pointer`}
        >
          Add to list
        </button>
      )}
      <span role="status" className="sr-only">
        {added && isListed ? 'Added to your list' : ''}
      </span>
      {refusal !== '' && (
        <p role="alert" className="w-full text-xs font-bold text-error">
          {refusal}
        </p>
      )}
    </>
  );
}
