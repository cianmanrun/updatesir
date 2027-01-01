select cron.schedule('hostzero-watch-v1','20 seconds','select public.hz_watch_tick()');
