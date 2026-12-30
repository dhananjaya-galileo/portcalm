if the server is not running mean crashing so run the command below
npx ts-node "./src/test-imports.ts"

how to run worker for mail service
for development # Install concurrently for running both processes
npm install -D concurrently

        # Run both API and worker together
        npm run dev:all

        # OR run them separately in different terminals:
        # Terminal 1 - API
        npm run dev

        # Terminal 2 - Worker
        npm run worker

    for production
        # Build
        npm run build

        # Start API (in one process/container)
        npm start

        # Start Worker (in another process/container)
        npm run start:worker
