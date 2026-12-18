import { useState } from 'react';
import { MAX_TAG_LENGTH, cleanTags, tagView, withTypedTag } from '@buybuild/utils/listing-form/post-branches';
import { CheckGroup, TextField } from './PostFields';
import './post-tags.css';

interface TagPickerProps {
  name: string;
  legend: string;
  /** The label of the field that adds a tag of the poster's own; say what it belongs to. */
  addLabel: string;
  suggestions: readonly string[];
  values: string[];
  onChange: (values: string[]) => void;
  /** Shown on the field that adds a tag, where the poster types their own. */
  error?: string;
}

/**
 * Suggestions to tick, and a field for anything else. A tag of the poster's
 * own shows as a chip that removes it; each tag counts once whatever its case.
 */
export function TagPicker({ name, legend, addLabel, suggestions, values, onChange, error }: TagPickerProps) {
  const [typed, setTyped] = useState('');
  const inputId = `post-${name}-own`;
  // "office" restored from a server draft or the agent portal ticks "Office".
  const { shown, custom, isFull, limit } = tagView(values, suggestions);
  const add = () => {
    if (isFull || typed.trim() === '') return;
    onChange(withTypedTag(values, suggestions, typed));
    setTyped('');
  };
  const remove = (tag: string) => {
    onChange(shown.filter((value) => value !== tag));
    // The chip is gone; keep the keyboard user in this question.
    document.getElementById(inputId)?.focus();
  };

  return (
    <>
      <CheckGroup
        name={name}
        legend={legend}
        options={suggestions.map((tag) => ({ value: tag, label: tag }))}
        values={shown}
        onChange={(next) => onChange(cleanTags(next))}
        hint={limit}
      />
      {custom.length > 0 ? (
        <ul className="property-post-tags" aria-label={`${legend}: your own`}>
          {custom.map((tag) => (
            <li key={tag}>
              <button type="button" className="property-post-tag" aria-label={`Remove ${tag}`} onClick={() => remove(tag)}>
                {tag}
                <span aria-hidden="true"> ×</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="property-post-tag-add">
        <TextField
          id={inputId}
          label={addLabel}
          value={typed}
          maxLength={MAX_TAG_LENGTH}
          onChange={setTyped}
          // Enter adds the tag here; it would otherwise send the whole step.
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            add();
          }}
          // Kept enabled at the limit so a keyboard user still reaches this.
          hint={limit}
          error={error}
          optional
        />
        <button type="button" className="property-post-textlink" onClick={add} disabled={typed.trim() === ''}>
          Add
        </button>
      </div>
    </>
  );
}
