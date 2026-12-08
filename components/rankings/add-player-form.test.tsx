import { isValidElement, type ReactNode } from "react";
import { expect, it, vi } from "vitest";

import Select from "@/components/ui/select";
import AddPlayerForm from "./add-player-form";

vi.mock("@/app/rankings/actions", () => ({ addPlayerAction: vi.fn() }));
vi.mock("react", async (importOriginal) => ({
  ...await importOriginal<typeof import("react")>(),
  useActionState: () => [{
    errors: { email: "Enter a valid email address." },
    values: { squad: "female", name: "Morgan Ellis", email: "invalid-email", position: "" },
  }, vi.fn(), false],
}));

function squadSelect(node: ReactNode): { key: string | null; defaultValue?: string } | undefined {
  if (Array.isArray(node)) {
    return node.map(squadSelect).find(Boolean);
  }
  if (!isValidElement<{ children?: ReactNode; defaultValue?: string }>(node)) {
    return;
  }
  if (node.type === Select) {
    return { key: node.key, defaultValue: node.props.defaultValue };
  }
  return squadSelect(node.props.children);
}

it("resets the select to the submitted squad after an unrelated form error", () => {
  expect(squadSelect(AddPlayerForm({ squad: "male" }))).toEqual({
    key: "female",
    defaultValue: "female",
  });
});
