/**
 * Label + required marker.
 *
 * The asterisk lives outside the `<label>` so it is not part of the field's
 * accessible name ("Email", not "Email *"). Screen readers announce the
 * requirement through the `required` attribute instead.
 */
export function FieldLabel({
  htmlFor,
  required = false,
  children,
}: {
  htmlFor: string;
  required?: boolean;
  children: string;
}) {
  return (
    <span className="flex items-center gap-0.5">
      <label htmlFor={htmlFor} className="text-sm font-medium text-ink-800">
        {children}
      </label>
      {required ? (
        <span aria-hidden="true" className="text-danger-600">
          *
        </span>
      ) : null}
    </span>
  );
}
