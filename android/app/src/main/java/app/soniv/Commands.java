package app.soniv;

/** What a media button asks the app to do: the numbers `souvlaki`'s Android backend reads. */
final class Commands {
    static final int PLAY = 1;
    static final int PAUSE = 2;
    static final int TOGGLE = 3;
    static final int NEXT = 4;
    static final int PREVIOUS = 5;
    static final int STOP = 6;
    static final int SEEK = 7;

    private Commands() {}
}
