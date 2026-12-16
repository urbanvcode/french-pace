// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import {
  Children,
  isValidElement,
  useState,
  type ReactNode,
  type SelectHTMLAttributes,
  type ChangeEvent,
} from "react";
import { Layers } from "lucide-react";
import VisualOptions, { type VisualOption } from "./VisualOptions";
function text(node: ReactNode): string {
  return Children.toArray(node)
    .map((child) =>
      typeof child === "string" || typeof child === "number"
        ? String(child)
        : isValidElement<{ children?: ReactNode }>(child)
          ? text(child.props.children)
          : "",
    )
    .join("");
}
function collect(
  children: ReactNode,
  inheritedDisabled = false,
): VisualOption[] {
  return Children.toArray(children).flatMap((child) => {
    if (
      !isValidElement<{
        children?: ReactNode;
        value?: string | number;
        disabled?: boolean;
      }>(child)
    )
      return [];
    if (child.type !== "option")
      return collect(
        child.props.children,
        inheritedDisabled || child.props.disabled,
      );
    const label = text(child.props.children);
    const value = String(child.props.value ?? label);
    return [
      {
        value,
        label,
        disabled: inheritedDisabled || child.props.disabled,
        icon: /^[A-C][12]$|^\d+$/.test(value) ? undefined : (
          <Layers size={14} />
        ),
      },
    ];
  });
}
export default function VisualSelect({
  children,
  value,
  defaultValue,
  onChange,
  disabled,
  name,
  id,
  className,
  style,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  const options = collect(children);
  const [local, setLocal] = useState(
    String(defaultValue ?? options[0]?.value ?? ""),
  );
  const selected = value === undefined ? local : String(value);
  return (
    <div className={className} style={style}>
      {name && (
        <input type="hidden" name={name} value={selected} disabled={disabled} />
      )}
      <VisualOptions
        id={id}
        label={props["aria-label"] || "Choix"}
        value={selected}
        options={options}
        disabled={disabled}
        onChange={(next) => {
          setLocal(next);
          onChange?.({
            target: { value: next, name: name || "" },
            currentTarget: { value: next, name: name || "" },
          } as ChangeEvent<HTMLSelectElement>);
        }}
      />
    </div>
  );
}
