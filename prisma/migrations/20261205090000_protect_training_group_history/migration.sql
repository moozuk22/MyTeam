-- A coach group delete must not remove its training groups and their attendance history.
-- NO ACTION (checked at the end of the statement) still lets a club delete cascade to both tables.
ALTER TABLE "club_custom_training_groups" DROP CONSTRAINT "club_custom_training_groups_coach_group_id_fkey";

ALTER TABLE "club_custom_training_groups"
ADD CONSTRAINT "club_custom_training_groups_coach_group_id_fkey"
FOREIGN KEY ("coach_group_id") REFERENCES "coach_groups"("id") ON DELETE NO ACTION ON UPDATE CASCADE;
