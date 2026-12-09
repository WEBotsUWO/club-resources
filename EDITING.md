# Editing the organization charts

## Try the preview

In a page with **?preview=1**, click **Edit chart** to try all editing features without a GitHub token. **Save preview** saves only in this browser. Nothing is published. **Reset preview** restores the local source chart.

## Connect to the real editor

1. Open the [WE Bots chart](https://webotsuwo.github.io/club-resources/webots/org-structure/) or [CHRC chart](https://webotsuwo.github.io/club-resources/chrc/org-structure/) without the preview parameter.
2. Click **Edit chart**.
3. Follow **Create editor token**. Create a fine-grained personal access token with resource owner **WEBotsUWO**, repository access **Only select repositories > club-resources**, and repository permission **Contents: Read and write**. An organization owner may need to approve it.
4. Paste the token into the password field and click **Connect editor**.

Each editor uses their own account and token. Tokens go only to GitHub over HTTPS and stay in page memory. They are never saved in browser storage, chart data, exports, the repository or a URL. Reconnect after closing or reloading.

## Roles and reporting

Click a card or use **Jump to**. Edit its title, responsibilities, category and reporting relationship. Responsibilities appear when hovering over the role title.

Rows follow the reporting relationships automatically. Choose a role under **Reports to**, or select **Top-level role** to give it no manager. There are no rank labels or senior-executive flags. The President and Faculty Advisor remain separate top-level roles in the WE Bots chart.

**Add report** creates a role beneath the selected role. **Add a top-level role** creates a role without a manager. A role cannot report to itself or its descendants; circular reporting is blocked. **Remove role** moves direct reports to its manager and keeps shared member bubbles connected. A top-level role with reports must have those reports reassigned before removal.

## Assign several people

In **People**, click **Add person** for each occupant. Each person has an independent name, email, Discord username and optional Discord user ID. Use the person's trash button to remove only that assignment. Removing every assignment leaves the position unassigned. All role cards use the same dimensions. Scroll inside a card's people list when it contains more names or longer names than fit at once; each person's contacts remain accessible.

For a clickable Discord profile, enable Discord Developer Mode, copy the person's user ID and enter it. A username without an ID gets a copy button. Email links open the visitor's email app. Only include information intended to be public.

The **Hiring for this role** checkbox gives the card a bright hiring badge and highlight. A position can already have people assigned while hiring for additional support.

## Categories

Categories control names and colors for positions and member bubbles. Use **Add category**, rename it, change its color, and choose it in a role or subteam's **Category** field.

Click the category's trash button to remove it. If it is in use, first select a replacement category; all affected positions and bubbles move there together. Nothing is deleted from the chart. Unused categories can be removed immediately. Keep at least one category.

## Shared subteams

Select a role and choose **Add subteam**. Give the bubble a name and category, then check one or more roles under **Led by**.

A subteam is a small name-only member bubble, without positions, assignees, hiring flags or contact fields. Multiple leaders connect to the same bubble. For example, Operations, Partnerships and Social Media can all lead to **Business team members**. A bubble must retain at least one parent and cannot have children of its own.

## Save, recover and publish

Undo and redo apply to the current session. Export downloads chart JSON as a backup. Browser drafts save automatically, including unfinished fields. Invalid titles, names, categories or contacts show an error and disable Publish until corrected; publication never bypasses validation. Names are required only for entries added under People; remove an empty person entry to leave a role unassigned.

Click **Publish** on a normal page when finished. **Saved to GitHub** confirms that the current club's JSON was committed. The other club's data is separate. The hosted fallback updates after the [Publish club resources workflow](https://github.com/WEBotsUWO/club-resources/actions/workflows/pages.yml) succeeds.

Public readers normally load the latest validated GitHub data. During GitHub outages or rate limits they see the hosted fallback, which may be older if deployment failed. Ask a maintainer to inspect a failed run; do not undo legitimate roster changes to satisfy tests.

If another editor changed the same file, publishing rejects your stale revision and keeps your draft. Export it, reload the latest chart, then reapply your changes. Drafts based on the current revision can be restored after reconnecting. Older drafts can be exported without overwriting newer published data. Old-format drafts retain their names and contacts when converted to the new format.

## Permissions

An organization or repository administrator manages access in [repository settings](https://github.com/WEBotsUWO/club-resources/settings/access). Grant Write access to authorized editors; visitors need no repository permission. Remove write access to revoke editing.

GitHub enforces permission on every real publish request. A read-only token may pass the account permission check but cannot publish. Token expiry, organization approval, protected branches and organization restrictions can also block publishing.

Repository access covers both clubs; folders are not separate security boundaries. Use a separate repository or server authorization if clubs eventually need distinct editor lists. Setup currently requires GitHub accounts and scoped tokens rather than one-click social login.

The current limits are 500 roles, 20 people per role and 500 member bubbles.
