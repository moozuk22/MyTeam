# Monthly fees

Fee settings remain in the members page's **Месечна такса** modal. Admins and coaches retain the existing fee-setting permissions.

## Price resolution

Online checkout and both manual-payment endpoints use `resolveMemberFee`:

1. An explicit fee exemption sets the fee to zero.
2. A positive `Player.paymentAmount` is a personal override.
3. Otherwise, a valid `Player.billingCoachGroupId` selects a member's group's current fee.
4. Without a selection, a single group or multiple groups with the same effective fee supply the price. Different effective fees require a billing-group choice.
5. A blank group fee inherits `Club.defaultPaymentAmount`; members without groups use that default directly.

The player editor shows the effective fee and the club default. Enter `0` and save to exempt the player until the fee changes. Select **Използвай групова / клубна такса** to restore the inherited fee. Existing players who inherit their fee continue to use the group or club fee.

A recorded zero fee appears as **Освободен от такса** in the monthly and yearly reports. The calculator excludes the record from revenue. A player with an explicit fee exemption is also excluded from outstanding fees. Manual recording accepts zero. Online checkout requires a positive amount. Pauses use separate settings.

Changing fees applies the current price to all periods included in a new payment, including older unpaid months. Existing payment logs are never repriced. Group selections follow future changes to that group's fee and are stored independently of personal overrides.

## Editing and conflicts

The **Месечна такса** settings show club and group fees, personal fees, exemptions, and billing-group choices. Use the player editor to set an exemption. Personal amounts change only through explicit edits. New members and imports default to personal zero instead of copying the club default.

The bulk coach-group membership modal loads a fee/membership snapshot in one request when opened. Selecting or deselecting a player computes the resulting fee in the browser and immediately shows any required billing-group choice in that same modal. Personal fees are explicitly marked as preserved. No checkbox change makes a server request. Save remains disabled until local conflicts are resolved, then sends assignments and billing choices together with the snapshot revision. The backend revalidates everything. A rejected save displays instructions and refreshes the snapshot; it no longer automatically opens a different modal. A manual fee-review button handles conflicts elsewhere in the club.

Fee changes, individual/bulk membership assignments, and group deletion validate the resulting effective prices. Conflicting changes require choices before the transaction writes anything. Deleting a selected group clears its selection; if remaining groups conflict, resolve their choices in the same modal before deletion. A coach group that still has training groups cannot be deleted (`409`, and the database foreign key is `NO ACTION`). In **Групи за треньори**, an administrator moves each training group to another coach group or to the club level first. A coach can delete only a coach group without training groups; otherwise the coach gets a message to ask an administrator. If a training group is added while the delete runs (the `club_custom_training_groups_coach_group_id_fkey` foreign key), the API returns `409` with a message to reopen the dialog and try again. Another foreign key error, a deadlock, or a serialization failure returns `409` with a general retry message. The server logs each such foreign key error. Another concurrent change (for example a fee edit) returns `409` with a general retry message. A delete from the fee window (`PATCH /payment-amount` with `deleteGroupId`) gives the same responses (`src/lib/coachGroupDeleteResponse.ts`). The fee window's `PATCH` also has the origin check and the club check. The move changes only `coach_group_id`, so players, trainings, attendance, and matches stay with the training group. The move request also sends `fromCoachGroupId`, the coach group that the panel shows. If another administrator moved the training group first, the API returns `409` with `code: "already_moved"` and changes nothing; the panel removes the row, loads the lists again, and shows the message. If another administrator deleted the training group, the API returns `404` with `code: "training_group_missing"`, and the panel does the same. A repeated move to the same target changes nothing and succeeds. If the target coach group is deleted during the move, the API returns `409`. After a move, the page loads the training groups again. A move also changes access: the coaches of the target coach group can then see and change the training group, its trainings, and its attendance history, and the coaches of the old coach group cannot. This is intended, because the club owns the groups. The move does not change the players' coach-group memberships. A club delete still removes all its groups. Removing a personal override also requires resolving any group conflict. Moving a member to another club requires removing existing group memberships first.

The fee service locks the club row and uses a serializable transaction. Modal saves include a revision of the settings they loaded; stale saves are rejected with instructions to reopen the modal. Bulk assignments are atomic rather than sequential per-player saves.

## Checkout snapshots

New IRISPay checkouts store `quotedPaidDates` as the exact ISO date list alongside the existing total/currency. Confirmation allocates the stored total over that list, including gaps caused by waived/already-paid months. Current fee settings are not consulted during confirmation. Link reuse also compares exact quoted dates.

Pre-existing checkout rows have no exact date snapshot and retain their legacy range interpretation. Their amounts and links are unchanged. The old data cannot reliably reconstruct a lost non-contiguous quote; such legacy cases may still require reconciliation. No historical snapshot is invented from today's waivers.

## Rollout

Apply `20261121120000_player_fee_exemptions` before serving the updated application. It adds the exemption flag with a default of false. It also excludes zero-fee records from new calculator entries and backfills. The calculator hides existing revenue entries linked to zero payments. It keeps the entries and payment records in the database.

Migration: `20261016160000_coach_group_fees`.

- Adds nullable group amounts, a nullable player billing-group reference, and exact checkout dates.
- Backs up player amounts matching their own club default in `player_fee_migration_backup`, then sets those matching amounts to zero. Different amounts are preserved. A deliberate personal fee equal to the club default becomes inherited pricing under the agreed migration rule.
- Does not modify payment logs or existing checkout amounts.

Apply the migration as part of a coordinated release before serving the new application. Avoid fee edits/member creation between data cleanup and application rollout: the old application still copies defaults into personal amounts. This implementation does not apply migrations to the connected database or deploy the application.

## Verification

Application tests cover hierarchy, group conflicts and choices, stale edits, preserving personal fees, migration behavior in an isolated PostgreSQL-compatible database, and online confirmation across a waived gap. A sample-data browser preview verifies conflict selection, Save gating, and editing/removing personal overrides. It does not charge a provider or access the connected database.
