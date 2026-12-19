# Snowball for Mac

[Watch the film](https://youtu.be/hZqQzHuvVH8) · [Try Snowball](https://camduncalfe.github.io/snowball/) · [Vote for Snowball](https://www.burnthechat.com/leaderboard/?project=1313a5b6-ba58-4721-bed7-4d263c97eaab)

Stay in the call. Leave with the next step.

Snowball attaches to a call window. Ask how long a design will take and you can change the scope together with a slider. Promise an outline and Snowball opens it for review after the call.

Powered by OpenUI.

## Try a call without recording

Run the app, leave both inputs off and choose Discovery. Open the agenda controls and type “I’ll send you an outline proposal tomorrow.” End the meeting. Open the outline, or choose Why to find the sentence behind it.

## Build the Mac beta

Apple silicon, macOS 26, Xcode 26, Node 22.12 or later and Python 3.

    npm ci
    npm test
    bash build.sh
    open build/Snowball.app

The local build uses an ad hoc signature. It is not notarized. Enable Apple Intelligence for model-generated controls. Basic mode uses rules. [Quickstart](Quickstart.txt) covers permissions, the window halo, recording, local storage and optional sharing.

## Where OpenUI does the work

Apple Speech transcribes the call. The [on-device model](native/LocalModel.swift) proposes a small set of controls, including number fields, formulas, choices and dates. [Validation](web/compose.mjs) checks that numbers came from the call and limits operations to known types. [Tool.jsx](web/Tool.jsx) maps the plan to registered components and the OpenUI Renderer draws them. Change an input and the total updates locally. Save the result to the meeting or dismiss it.

The [call panel](web/ui.jsx) also uses OpenUI for decisions and next steps. Speech can be misheard. Check the source before acting.

## Privacy

Get everyone’s permission before recording. Transcription runs on the Mac. Local notes and stills are encrypted. Videos and files shared with an agent are not encrypted by Snowball. [Agent setup](agent/AGENTS.txt) explains how to share a selected meeting. The app does not send email or invite people on your behalf.
