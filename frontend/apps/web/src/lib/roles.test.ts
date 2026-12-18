import { describe, expect, it } from "vitest";
import {
  canAddBack,
  canAddMembers,
  canMakeAdmin,
  canRemoveAdmin,
  canRemoveMember,
  initialRoles,
  isAdmin,
  makeAdmin,
  removeAdmin,
  removeMember,
  roleOf,
} from "./roles";

const crew = ["utkarsh", "ankit", "aiiyan", "pranay"];

describe("crew roles (ADR-0020)", () => {
  it("makes the creator the only admin at the start", () => {
    const roles = initialRoles(crew, "utkarsh");
    expect(roles).toEqual({
      utkarsh: "admin",
      ankit: "crew",
      aiiyan: "crew",
      pranay: "crew",
    });
  });

  it("treats anyone unknown, or nobody signed in, as crew", () => {
    const roles = initialRoles(crew, "utkarsh");
    expect(roleOf(roles, "stranger")).toBe("crew");
    expect(isAdmin(roles, null)).toBe(false);
  });

  it("lets only an admin add people", () => {
    const roles = initialRoles(crew, "utkarsh");
    expect(canAddMembers(roles, "utkarsh")).toBe(true);
    expect(canAddMembers(roles, "ankit")).toBe(false);
    expect(canAddMembers(roles, null)).toBe(false);
  });

  it("lets an admin make a crew member an admin", () => {
    const roles = makeAdmin(initialRoles(crew, "utkarsh"), "utkarsh", "ankit");
    expect(roles.ankit).toBe("admin");
    // A trip can have several admins, and a new admin can promote too.
    const more = makeAdmin(roles, "ankit", "pranay");
    expect(more.pranay).toBe("admin");
  });

  it("stops crew from promoting anyone, themselves included", () => {
    const roles = initialRoles(crew, "utkarsh");
    expect(canMakeAdmin(roles, "ankit", "pranay")).toBe(false);
    expect(canMakeAdmin(roles, "ankit", "ankit")).toBe(false);
    expect(makeAdmin(roles, "ankit", "ankit")).toBe(roles);
  });

  it("does nothing when the person is already an admin", () => {
    const roles = initialRoles(crew, "utkarsh");
    expect(canMakeAdmin(roles, "utkarsh", "utkarsh")).toBe(false);
    expect(makeAdmin(roles, "utkarsh", "utkarsh")).toBe(roles);
  });

  it("never takes admin from the last admin, even if they ask", () => {
    const roles = initialRoles(crew, "utkarsh");
    expect(canRemoveAdmin(roles, "utkarsh", "utkarsh")).toBe(false);
    expect(removeAdmin(roles, "utkarsh", "utkarsh")).toBe(roles);
  });

  it("lets an admin take admin away, or step down, while another admin is left", () => {
    const two = makeAdmin(initialRoles(crew, "utkarsh"), "utkarsh", "ankit");
    // Ankit can take admin away from the trip creator: no special protection.
    expect(removeAdmin(two, "ankit", "utkarsh")).toMatchObject({
      utkarsh: "crew",
      ankit: "admin",
    });
    // Or Utkarsh can step down himself.
    expect(removeAdmin(two, "utkarsh", "utkarsh")).toMatchObject({
      utkarsh: "crew",
      ankit: "admin",
    });
    // Crew can do neither.
    expect(canRemoveAdmin(two, "pranay", "ankit")).toBe(false);
  });

  it("lets an admin remove anyone else, admins included, but not themselves", () => {
    const two = makeAdmin(initialRoles(crew, "utkarsh"), "utkarsh", "ankit");
    expect(canRemoveMember(two, [], "utkarsh", "utkarsh")).toBe(false);
    expect(canRemoveMember(two, [], "pranay", "aiiyan")).toBe(false);
    const result = removeMember(two, [], "utkarsh", "ankit");
    expect(result).toEqual({
      roles: { ...two, ankit: "crew" },
      removed: ["ankit"],
    });
    // Someone already removed cannot be removed twice.
    expect(removeMember(two, ["ankit"], "utkarsh", "ankit")).toBeNull();
  });

  it("lets only an admin add a removed person back", () => {
    const roles = initialRoles(crew, "utkarsh");
    expect(canAddBack(roles, ["pranay"], "utkarsh", "pranay")).toBe(true);
    expect(canAddBack(roles, ["pranay"], "ankit", "pranay")).toBe(false);
    expect(canAddBack(roles, [], "utkarsh", "pranay")).toBe(false);
  });
});
