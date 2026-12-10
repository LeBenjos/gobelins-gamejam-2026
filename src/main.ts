import Experience from './experiences/Experience';

Experience.init().catch((error: unknown) => {
    console.error(error);
});
