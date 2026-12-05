import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { CoachGroupTrainingGroupsMove, trainingGroupMoveBody, isNoLongerInCoachGroup, isTargetGone } from "./CoachGroupTrainingGroupsMove";

const coachGroups = [{ id: "old", name: "Иван" }, { id: "new", name: "Мария" }];
const render = (trainingGroups: { id: string; name: string }[]) => renderToStaticMarkup(
  <CoachGroupTrainingGroupsMove clubId="club" coachGroupId="old" coachGroups={coachGroups} trainingGroups={trainingGroups} onMoved={() => {}} onTargetGone={() => {}} />,
);

it("offers the other coach groups and the club level, not the group that is deleted", () => {
  const html = render([{ id: "blue", name: "Сини" }]);
  expect(html).toContain("Сини");
  expect(html).toContain("Без група за треньори (на ниво клуб)");
  expect(html).toContain(">Мария</option>");
  expect(html).not.toContain(">Иван</option>");
  expect(html).toContain('for="move-training-group-blue"');
  expect(html).toContain("историята на присъствията остават");
});

it("tells the admin that the coach group can be deleted when all training groups moved", () => {
  const html = render([]);
  expect(html).toContain("Сега можете да изтриете групата");
  expect(html).not.toContain("<select");
});

it("sends the coach group that the panel shows, so an old panel cannot undo another move", () => {
  expect(trainingGroupMoveBody("club", "old")).toEqual({ coachGroupId: null, fromCoachGroupId: "old" });
  expect(trainingGroupMoveBody("new", "old")).toEqual({ coachGroupId: "new", fromCoachGroupId: "old" });
});

it("drops a training group from the list only when another admin already moved it", () => {
  expect(isNoLongerInCoachGroup(409, { code: "already_moved" })).toBe(true);
  // A deleted target or a conflict: the training group is still here, so the admin can try again.
  expect(isNoLongerInCoachGroup(409, { error: "Опитайте отново" })).toBe(false);
  expect(isNoLongerInCoachGroup(404, { code: "already_moved" })).toBe(false);
});

it("drops a training group from the list when another admin deleted it, but not when the target is gone", () => {
  expect(isNoLongerInCoachGroup(404, { code: "training_group_missing" })).toBe(true);
  expect(isNoLongerInCoachGroup(404, { code: "target_missing" })).toBe(false);
});

it("asks for a new coach group list when the target coach group is gone", () => {
  expect(isTargetGone(404, { code: "target_missing" })).toBe(true);
  expect(isTargetGone(409, { code: "target_missing" })).toBe(true);
  expect(isTargetGone(409, { code: "already_moved" })).toBe(false);
  expect(isTargetGone(409, { error: "Опитайте отново" })).toBe(false);
});
