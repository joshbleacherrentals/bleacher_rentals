"use client";

import { FileText, MousePointer2 } from "lucide-react";
import { DemoFrame } from "@/features/changelog/components/DemoFrame";
import { useDemoLoop } from "@/features/changelog/hooks/useDemoLoop";
import { cn } from "@/lib/utils";
import {
  ChatWindow,
  Composer,
  Feed,
  Message,
  PdfCard,
  PendingPdf,
  PendingPhoto,
  Photo,
  Typed,
  Typing,
} from "./ChatParts";

const TEXT = "Here is the site.";
//             empty  drag in  over it  uploading  I type  sent
const STEPS = [1200, 1000, 900, 1300, 1700, 4500] as const;

export function FilesDemo() {
  const loop = useDemoLoop(STEPS);
  const { step } = loop;
  const dragging = step === 1 || step === 2;
  const waiting = step === 3 || step === 4;
  return (
    <DemoFrame
      loop={loop}
      label="A photo and a PDF are dropped on a chat, upload in the message box, and are sent with a message."
    >
      <div className="relative">
        <ChatWindow className="h-[400px]">
          <Feed>
            <Message from="sam" time="1:58 PM">
              The driver leaves at 3.
            </Message>
            <Message from="ann" time="2:10 PM">
              Do we have a photo of the site?
            </Message>
            {step === 5 && (
              <Message from="me" time="2:12 PM">
                <span className="mb-1 flex flex-wrap gap-2 py-1">
                  <span className="block h-[120px] w-[187px] overflow-hidden rounded-md border border-gray-200">
                    <Photo />
                  </span>
                  <PdfCard name="Site map.pdf" />
                </span>
                {TEXT}
              </Message>
            )}
          </Feed>
          <Typing name={null} />
          <Composer
            ready={step === 4}
            files={
              waiting && (
                <>
                  <PendingPhoto uploading={step === 3} />
                  <PendingPdf name="Site map.pdf" uploading={step === 3} />
                </>
              )
            }
          >
            {step === 4 ? <Typed text={TEXT} /> : undefined}
          </Composer>
          {dragging && (
            <div className="absolute inset-0 z-10 flex items-center justify-center rounded border-2 border-dashed border-blue-400 bg-blue-50/90 text-base font-medium text-blue-700 motion-safe:animate-in motion-safe:fade-in">
              Drop files here
            </div>
          )}
        </ChatWindow>
        {step < 3 && (
          <div
            className={cn(
              "absolute z-20 flex transition-all duration-1000 ease-out",
              step === 0 ? "top-[85%] left-full opacity-0" : "top-[62%] left-1/2 opacity-100",
            )}
          >
            <span className="block h-14 w-20 -rotate-6 overflow-hidden rounded-md border border-gray-200 shadow-lg">
              <Photo />
            </span>
            <span className="-ml-6 flex h-14 w-12 rotate-6 items-center justify-center rounded-md border border-gray-200 bg-white shadow-lg">
              <FileText className="size-6 text-red-600" strokeWidth={1.5} />
            </span>
            <MousePointer2 className="-mt-1 -ml-3 size-5 fill-gray-900 text-white" />
          </div>
        )}
      </div>
    </DemoFrame>
  );
}
