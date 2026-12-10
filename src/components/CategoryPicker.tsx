import { useId, useState } from 'react';
import { validateCategoryName, type Result } from '../domain/habits';
import styles from './HabitFormModal.module.css';

interface CategoryPickerProps {
  value: string;
  categories: readonly string[];
  onChange: (category: string) => void;
  onAddCategory?: (name: string) => Result<string>;
}

export function CategoryPicker({
  value,
  categories,
  onChange,
  onAddCategory,
}: CategoryPickerProps) {
  const pickerId = useId();
  const categoryId = `${pickerId}-category`;
  const customCategoryId = `${pickerId}-custom-category`;
  const [extraCategories, setExtraCategories] = useState<string[]>([]);
  const [newCategory, setNewCategory] = useState('');
  const [categoryError, setCategoryError] = useState<string | null>(null);

  const localCategories: string[] = [...categories];
  for (const candidate of [value, ...extraCategories]) {
    if (candidate && !localCategories.some((c) => c.toLowerCase() === candidate.toLowerCase())) {
      localCategories.push(candidate);
    }
  }

  const handleAddCategory = () => {
    const validationError = validateCategoryName(newCategory);
    if (validationError) {
      setCategoryError(validationError);
      return;
    }
    const trimmed = newCategory.trim();
    setCategoryError(null);
    if (onAddCategory) {
      const result = onAddCategory(trimmed);
      if (!result.ok) {
        setCategoryError(result.error);
        return;
      }
      const canonical = result.value;
      setExtraCategories((prev) =>
        prev.some((c) => c.toLowerCase() === canonical.toLowerCase()) ? prev : [...prev, canonical]
      );
      onChange(canonical);
    } else {
      const existing = localCategories.find((c) => c.toLowerCase() === trimmed.toLowerCase());
      if (existing) {
        onChange(existing);
      } else {
        setExtraCategories((prev) => [...prev, trimmed]);
        onChange(trimmed);
      }
    }
    setNewCategory('');
  };

  return (
    <div className={styles.field}>
      <label className={styles.subField} htmlFor={categoryId}>
        <span>Category (optional)</span>
        <select
          id={categoryId}
          name="category"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">None (Uncategorized)</option>
          {localCategories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </label>
      <div className={styles.newCategoryRow}>
        <label className="sr-only" htmlFor={customCategoryId}>
          Custom category
        </label>
        <input
          id={customCategoryId}
          name="custom-category"
          type="text"
          placeholder="Add custom category..."
          value={newCategory}
          onChange={(e) => {
            setNewCategory(e.target.value);
            setCategoryError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAddCategory();
            }
          }}
        />
        <button type="button" className={styles.secondary} onClick={handleAddCategory}>
          Add category
        </button>
      </div>
      {categoryError && (
        <p role="alert" className={styles.error}>
          {categoryError}
        </p>
      )}
    </div>
  );
}
