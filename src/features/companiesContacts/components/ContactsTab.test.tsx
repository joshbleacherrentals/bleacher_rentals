import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("../hooks/useContactsAll", () => ({
  useContactsAll: () => ({ contacts: [], isLoading: false }),
}));

// The modal is a marker that keeps what it was given, so the page's answer to a new contact can be
// called directly.
const modal = vi.hoisted(() => ({ props: null as null | Record<string, any> }));
vi.mock("./CreateContactModal", () => ({
  CreateContactModal: (props: Record<string, any>) => {
    modal.props = props;
    return null;
  },
}));

import { ContactsTab } from "./ContactsTab";

describe("ContactsTab", () => {
  it("opens a contact's page once it is created from the list", () => {
    renderToStaticMarkup(<ContactsTab />);

    modal.props!.onCreated({ id: "848f37a2-8319-4e46-98e9-41070a9d0d0d", displayName: "Pat" });

    expect(push).toHaveBeenCalledWith("/contacts/848f37a2-8319-4e46-98e9-41070a9d0d0d");
  });
});
