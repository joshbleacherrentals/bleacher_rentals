"use client";

import { DemoFrame } from "@/features/changelog/components/DemoFrame";
import { useDemoLoop } from "@/features/changelog/hooks/useDemoLoop";
import { ChatWindow, Composer, Feed, Mention, Message, Reaction, Typed, Typing } from "./ChatParts";

const MINE = "Confirmed. I'll send the map tonight.";
//             Ann  +2nd  Sam types  Sam  my 👍  I type  sent  Ann reacts
const STEPS = [1400, 1800, 2200, 1600, 1600, 2600, 1300, 4500] as const;

export function ChatDemo() {
  const loop = useDemoLoop(STEPS);
  const { step } = loop;
  return (
    <DemoFrame
      loop={loop}
      label="A chat: Ann asks Sam to check the setup time, Sam answers, you react with a thumbs up and write back."
    >
      <ChatWindow className="h-[400px]">
        <Feed>
          <Message from="sam" time="9:12 AM">
            The Lakeside trailers are back in the yard.
          </Message>
          <Message from="ann" time="9:41 AM">
            We got the Spring Fair booking!
          </Message>
          {step >= 1 && (
            <Message from="ann" time="9:41 AM" continued>
              <Mention>@Sam Reed</Mention> can you check the setup time? The gate opens early.
            </Message>
          )}
          {step >= 3 && (
            <Message
              from="sam"
              time="9:43 AM"
              footer={
                step >= 4 && (
                  <div className="mt-1">
                    <Reaction emoji="👍" count={1} mine />
                  </div>
                )
              }
            >
              8 AM works. The driver will call ahead.
            </Message>
          )}
          {step >= 6 && (
            <Message
              from="me"
              time="9:44 AM"
              footer={
                step >= 7 && (
                  <div className="mt-1">
                    <Reaction emoji="🎉" count={2} />
                  </div>
                )
              }
            >
              {MINE}
            </Message>
          )}
        </Feed>
        <Typing name={step === 2 ? "Sam Reed" : null} />
        <Composer ready={step === 5}>{step === 5 ? <Typed text={MINE} /> : undefined}</Composer>
      </ChatWindow>
    </DemoFrame>
  );
}
