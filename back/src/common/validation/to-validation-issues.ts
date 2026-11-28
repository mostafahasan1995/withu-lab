import { getMetadataStorage, ValidationError } from 'class-validator';
import { ValidationIssue } from './validation-failed.exception';

interface RuleSpec {
  /** The rule key, or a function when the constraint maps to several rules. */
  rule: string | ((constraints: unknown[]) => string);
  args?: (constraints: unknown[]) => Record<string, unknown>;
}

const REQUIRED = 'required';
const firstAs =
  (name: string) =>
  (constraints: unknown[]): Record<string, unknown> => ({
    [name]: constraints[0],
  });

// class-validator constraint name -> Laravel rule message.
const RULES: Record<string, RuleSpec> = {
  isDefined: { rule: REQUIRED },
  isNotEmpty: { rule: REQUIRED },
  isString: { rule: 'string' },
  isInt: { rule: 'integer' },
  isNumber: { rule: 'numeric' },
  isNumberString: { rule: 'numeric' },
  isBoolean: { rule: 'boolean' },
  isEmail: { rule: 'email' },
  isIn: { rule: 'in' },
  isEnum: { rule: 'in' },
  isUUID: { rule: 'uuid' },
  isDate: { rule: 'date' },
  isDateString: { rule: 'date' },
  isISO8601: { rule: 'date' },
  isArray: { rule: 'array' },
  isUrl: { rule: 'url' },
  matches: { rule: 'regex' },
  min: { rule: 'min_numeric', args: firstAs('min') },
  max: { rule: 'max_numeric', args: firstAs('max') },
  minLength: { rule: 'min_string', args: firstAs('min') },
  maxLength: { rule: 'max_string', args: firstAs('max') },
  arrayMinSize: { rule: 'min_array', args: firstAs('min') },
  arrayMaxSize: { rule: 'max_array', args: firstAs('max') },
  isBetween: {
    rule: 'between_numeric',
    args: ([min, max]) => ({ min, max }),
  },
  arrayNotEmpty: { rule: REQUIRED },
  dateFormat: { rule: 'date_format', args: firstAs('format') },
  after: { rule: 'after', args: firstAs('date') },
  beforeOrEqual: { rule: 'before_or_equal', args: firstAs('date') },
  afterOrEqual: { rule: 'after_or_equal', args: firstAs('date') },
  gt: { rule: 'gt_numeric', args: firstAs('value') },
  // @Length(n, n) is Laravel `size:n`, @Length(min, max) is `between:min,max`.
  isLength: {
    rule: ([min, max]) => (min === max ? 'size_string' : 'between_string'),
    args: ([min, max]) => ({ min, max, size: min }),
  },
  // Catalog validators (src/catalog/common/dto-helpers.ts).
  isTimeHi: { rule: 'date_format', args: () => ({ format: 'H:i' }) },
  isDateYmd: { rule: 'date_format', args: () => ({ format: 'Y-m-d' }) },
  isGreaterThan: { rule: 'gt_numeric', args: firstAs('value') },
  isAfterDate: { rule: 'after', args: firstAs('date') },
};

export function toValidationIssues(
  errors: ValidationError[],
  parentPath = '',
): ValidationIssue[] {
  return errors.flatMap((error) => {
    const path = parentPath
      ? `${parentPath}.${error.property}`
      : error.property;
    return [
      ...ownIssues(error, path),
      ...toValidationIssues(error.children ?? [], path),
    ];
  });
}

function ownIssues(error: ValidationError, path: string): ValidationIssue[] {
  const issues = Object.entries(error.constraints ?? {}).map(
    ([name, message]): ValidationIssue => {
      const spec = RULES[name];
      const constraints = constraintsOf(error, name);
      return {
        path,
        rule:
          typeof spec?.rule === 'function'
            ? spec.rule(constraints)
            : (spec?.rule ?? name),
        args: spec?.args?.(constraints) ?? {},
        fallback: message,
      };
    },
  );
  // Like Laravel: a missing field reports only "required".
  const required = issues.find((issue) => issue.rule === REQUIRED);
  return required ? [required] : issues;
}

// Rule arguments (e.g. the 1 in @Min(1)) are not on ValidationError,
// so they are read from class-validator's public metadata storage.
function constraintsOf(error: ValidationError, name: string): unknown[] {
  const target = error.target?.constructor;
  if (!target) {
    return [];
  }
  const metadata = getMetadataStorage()
    .getTargetValidationMetadatas(target, '', true, false)
    .find(
      (meta) =>
        meta.propertyName === error.property &&
        (meta.name ?? meta.type) === name,
    );
  return metadata?.constraints ?? [];
}
