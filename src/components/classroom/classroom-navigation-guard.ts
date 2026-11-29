export const CLASSROOM_NAVIGATION_REQUEST_EVENT = "classroom:navigation-request";

export function requestClassroomNavigation() {
    if (typeof window === "undefined") return true;
    return window.dispatchEvent(
        new CustomEvent(CLASSROOM_NAVIGATION_REQUEST_EVENT, { cancelable: true })
    );
}
