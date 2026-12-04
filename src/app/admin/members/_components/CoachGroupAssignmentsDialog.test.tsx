import { isValidElement, type ReactElement, type ReactNode, type SetStateAction } from "react";
import { expect, it, vi } from "vitest";
import { CoachGroupAssignmentsDialog } from "./CoachGroupAssignmentsDialog";

type Props = Parameters<typeof CoachGroupAssignmentsDialog>[0];

function findSelectVisible(node: ReactNode): ReactElement<{ onClick: () => void }> | undefined {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findSelectVisible(child);
      if (found) return found;
    }
  }
  if (!isValidElement<{ children?: ReactNode; onClick: () => void }>(node)) return;
  if (node.type === "button" && JSON.stringify(node.props.children).includes("Избери всички видими")) return node;
  return findSelectVisible(node.props.children);
}

it("adds filtered players without losing prior selections and clears each search", () => {
  const original = new Set(["existing"]);
  let selected = original;
  const clearSearch = vi.fn();
  const assignments = {
    bulkCoachGroupTargetId: "group",
    bulkCoachGroupSelectedIds: selected,
    bulkCoachGroupVisibleMembers: [{ id: "alex", fullName: "Александър", teamGroup: null }],
    bulkCoachGroupSearchTerm: "алек",
    bulkCoachGroupFeePreview: [],
    setBulkCoachGroupSelectedIds: (update: SetStateAction<Set<string>>) => {
      selected = typeof update === "function" ? update(selected) : update;
    },
    setBulkCoachGroupSearchTerm: clearSearch,
  } as unknown as Props["coachGroupAssignments"];
  const click = () => {
    const tree = CoachGroupAssignmentsDialog({
      coachGroupAssignments: assignments,
      coachGroupManagement: { coachGroups: [] },
      clubSettings: {} as Props["clubSettings"],
    });
    const button = findSelectVisible(tree);
    expect(button).toBeDefined();
    button!.props.onClick();
  };

  click();
  expect([...selected]).toEqual(["existing", "alex"]);
  expect([...original]).toEqual(["existing"]);
  expect(clearSearch).toHaveBeenLastCalledWith("");

  assignments.bulkCoachGroupVisibleMembers = [
    { id: "next", fullName: "Борис", teamGroup: null },
  ] as Props["coachGroupAssignments"]["bulkCoachGroupVisibleMembers"];
  click();
  click();
  expect([...selected]).toEqual(["existing", "alex", "next"]);
  expect(clearSearch).toHaveBeenCalledTimes(3);
});
