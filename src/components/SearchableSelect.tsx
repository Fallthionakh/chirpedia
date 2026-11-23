import { Children, isValidElement, useId, useMemo, useRef, type ReactNode, type SelectHTMLAttributes } from "react";
import { CreatableSelect } from "@/components/CreatableSelect";
import type { SelectOption } from "@/lib/select-options";

type Props = SelectHTMLAttributes<HTMLSelectElement> & { onCreate?: (label: string) => Promise<string | null> };
function optionText(node: ReactNode): string {
  return Children.toArray(node).map(child => isValidElement<{ children?: ReactNode }>(child) ? optionText(child.props.children) : String(child)).join("");
}
export function readSelectOptions(children: ReactNode, groupDisabled = false): SelectOption[] {
  return Children.toArray(children).flatMap(child => {
    if (!isValidElement<{ children?: ReactNode; value?: string | number; disabled?: boolean }>(child)) return [];
    if (child.type === "option") {
      const libelle = optionText(child.props.children);
      return [{ id: String(child.props.value ?? libelle), libelle, disabled: groupDisabled || !!child.props.disabled }];
    }
    return readSelectOptions(child.props.children, groupDisabled || !!child.props.disabled);
  });
}

/** Keep real native change events and form values while adding a searchable view.
 * Creation is explicit: closed vocabularies and foreign keys never accept free text.
 */
export function SearchableSelect({ children, className, onCreate, id, ...props }: Props) {
  const nativeRef = useRef<HTMLSelectElement>(null);
  const generatedId = useId();
  const options = useMemo(() => readSelectOptions(children), [children]);
  const empty = options.find(o => o.id === "");
  const value = String(props.value ?? props.defaultValue ?? options[0]?.id ?? "");
  return <span className={`inline-block min-w-0 max-w-full align-middle ${className?.includes("w-full") ? "w-full" : ""}`}>
    <select {...props} ref={nativeRef} value={value} id={`${generatedId}-native`} tabIndex={-1} aria-hidden="true" className="sr-only" onFocus={() => document.getElementById(id ?? generatedId)?.focus()}>
      {children}
      {value && !options.some(o => o.id === value) && <option value={value}>{value}</option>}
    </select>
    <CreatableSelect id={id ?? generatedId} value={value} options={options.filter(o => o.id !== "")} empty={empty?.libelle ?? "—"} allowEmpty={!!empty && !empty.disabled} required={props.required} disabled={props.disabled}
      ariaLabel={props["aria-label"] ?? props.title} ariaLabelledBy={props["aria-labelledby"]} className={className} onCreate={onCreate}
      onChange={next => {
        const select = nativeRef.current;
        if (!select) return;
        if (!Array.from(select.options).some(o => o.value === next)) select.add(new Option(next, next));
        select.value = next;
        select.dispatchEvent(new Event("change", { bubbles: true }));
      }} />
  </span>;
}