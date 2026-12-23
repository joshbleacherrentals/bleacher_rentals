"use client";
import Image from "next/image";
import { UserButton } from "@clerk/nextjs";
import { AlertsDropDown } from "@/features/alerts/components/AlertsDropDown";
import { CurrentSprintHeaderLink } from "@/app/roadmap/_lib/components/CurrentSprintHeaderLink";
import { ProductDropDown } from "@/features/changelog/components/ProductDropDown";
import { ChatNotificationsDropDown } from "@/features/conversations/components/ChatNotificationsDropDown";
import { PopUpSetup } from "@/features/conversations/components/PopUpSetup";
import { InboundLeadsWait } from "@/features/quotesAndBookings/components/InboundLeadsWait";
import { SyncProgressBar } from "@/components/SyncProgressBar";
import { useInternalChatCapabilities } from "@/features/conversations/hooks/useInternalChatCapabilities";
import { ChristmasHeaderDecor } from "@/features/christmasHeader/components/ChristmasHeaderDecor";
import { SantaHat } from "@/features/christmasHeader/components/SantaHat";
import { useIsChristmasSeason } from "@/features/christmasHeader/hooks/useIsChristmasSeason";
import { BirthdayHeaderDecor } from "@/features/birthdayHeader/components/BirthdayHeaderDecor";
import { useIsBirthdayGreetingDay } from "@/features/birthdayHeader/hooks/useIsBirthdayGreetingDay";

const Header = () => {
  const environment = process.env.NEXT_PUBLIC_ENVIRONMENT;
  const { useInternalChat: showChatNotifications } = useInternalChatCapabilities();
  const festive = useIsChristmasSeason();
  const birthday = useIsBirthdayGreetingDay();

  const getEnvironmentConfig = () => {
    if (environment === "development") {
      return {
        show: true,
        bgColor: "bg-green-700",
        message: "Development - Changes won't affect production data",
      };
    } else if (environment === "staging") {
      return {
        show: true,
        bgColor: "bg-red-700",
        message: "Staging - Changes won't affect production data",
      };
    }
    return { show: false, bgColor: "", message: "" };
  };

  const envConfig = getEnvironmentConfig();

  return (
    <>
      {envConfig.show && (
        <div
          className={`${envConfig.bgColor} text-white text-center py-1 px-4 text-sm font-medium`}
        >
          {envConfig.message}
        </div>
      )}
      <header
        className={`bg-darkBlue text-white py-2 px-2 shadow-md ${festive || birthday ? "relative z-10" : ""}`}
      >
        {festive && <ChristmasHeaderDecor />}
        {birthday && <BirthdayHeaderDecor />}
        <div className="flex justify-between items-center">
          {/* <p className="text-2xl font-bold ml-6">Bleacher Rentals</p> */}
          <Image
            className="ml-2 h-8 w-auto"
            src="/dash-logo-white.png"
            alt="Dash"
            width={1900}
            height={418}
            priority
          />
          <div className="flex items-center mr-2 relative">
            <InboundLeadsWait />
            <div className="relative flex items-center  mr-4">
              <CurrentSprintHeaderLink />
              <ProductDropDown />
              <SyncProgressBar />
            </div>
            {showChatNotifications && (
              <div className="mr-3">
                <ChatNotificationsDropDown />
              </div>
            )}
            <div className="mr-3">
              <AlertsDropDown />
            </div>
            <div className="relative flex">
              <UserButton />
              {festive && <SantaHat width={18} className="-top-[11px] left-[9px] rotate-[8deg]" />}
            </div>
          </div>
        </div>
      </header>
      {showChatNotifications && <PopUpSetup />}
    </>
  );
};

export default Header;
