---
name: solumflow-klantupdate
description: After a pull request of a client's website is merged, posts a short update in plain words in the client's project channel in SolumFlow and writes the time on the project's service. The project, channel and service of a repository are chosen once with a person and kept in `.solumflow/klantupdate.json`; an automation then runs it on every merge without asking. Use it when someone says "stuur de klant een update", "zet in SolumFlow wat er gemerged is", "schrijf de uren van deze PR", "richt de klantupdate in voor deze repo", or when an automation hands it a merged pull request. Needs the SolumFlow tools in the project (the skill `solumflow-koppelen` sets them up).
---

# Client update after a merge

A merged pull request becomes two things in SolumFlow: a short message in the client's project channel, and a time entry on the project. The client reads the message, sometimes by mail, so it is written for them: what changed for them, in plain words, without code or jargon.

There are two ways this skill runs:

- **Set-up, with a person:** once per repository. Choose project, channel and service, save them.
- **After a merge, without a person:** an automation hands you the pull request. Nobody can answer a question, so you only act on what the set-up saved; anything unclear means you stop and say why in your run's output.

## Step 0: the tools

You need `list_projects`, `list_project_channels`, `post_project_message`, `list_project_services` and `add_time_entry` of the SolumFlow server. Missing: say that the project has no SolumFlow connection yet and point to the skill `solumflow-koppelen`. Stop.

## Set-up (once per repository)

1. **Project.** Call `list_projects` and let the person choose the client's project. Show names, not ids.
2. **Channel.** Call `list_project_channels` and let the person choose the channel the updates go to. A channel that is missing may first have to be allowed for this connection in SolumFlow (Instellingen → API-sleutels, or the connection's rights); say so.
3. **Service.** Call `list_project_services` with the project and let the person choose the service and hour type the time goes on.
4. **Save** `.solumflow/klantupdate.json` in the repository root and commit it:

```json
{
  "projectId": "…",
  "projectName": "…",
  "threadId": "…",
  "channelName": "…",
  "serviceId": "…",
  "hourTypeId": "…",
  "language": "nl"
}
```

`language` is the language the client reads (ask; usually `nl`). Names are only there so a person reading the file knows what the ids are.

## After a merge

You get the pull request from the automation (repository, number, title, body, merged time) or, by hand, from `gh pr view <number> --json number,title,body,mergedAt,commits,files,labels`.

1. **Read the settings.** No `.solumflow/klantupdate.json` on the default branch: stop, and say the set-up has not been done for this repository.
2. **Skip what the client does not need.** No message and no time when the pull request carries the label `geen-klantupdate`, or only changes tests, CI, tooling or dependencies (title starts with `chore`, `ci`, `test`, `build` or `deps`, or every changed file is of that kind). Say that you skipped it and why.
3. **Write the message** in `language`, three to six sentences:
   - what the client sees or can do now, per change, in their words ("Op de contactpagina staat nu een kaart");
   - nothing technical: no file names, branch names, commit hashes, library names;
   - nothing that is not in the pull request; no promises about what comes next unless the body says so;
   - no greeting line and no signature: it is posted in the person's name.
4. **Post it** with `post_project_message` (`threadId` from the settings). Send `messageId` = a UUID v5 of `<repository>#<number>` (or any UUID you derive the same way every time), so a second run for the same pull request does not post twice.
5. **Estimate the time** from the commits of the pull request (`gh pr view <number> --json commits`): sort by time; 15 minutes for the first commit; for each next commit the time since the previous one, at most 60 minutes. Round up to a quarter of an hour. Write it with `add_time_entry`: `projectId`, `serviceId`, `hourTypeId` from the settings, `workedOn` = the day of the merge, `minutes`, and `description` = "<title of the pull request> (PR #<number>, geschat uit commits)". Leave `billable` out, so the service decides.
6. **Report** in the run's output: the message as posted, the minutes and how you counted them, and the link of the pull request.

## When something fails

- `forbidden`: the connection lacks the right to post or to write time. Say which; a person signs in again and ticks it.
- The channel or service in the settings no longer exists: stop and say the set-up has to be done again.
- Never retry a failed post with a new `messageId`: that can post twice.
