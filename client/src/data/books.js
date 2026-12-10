export const GENRE_TAXONOMY={
    "Fiction":{
        hasSubgenres:true,
        subgenres:["Fantasy","Mystery","Crime Fiction","Thriller & Suspense",
            "Horror","Romance","Science Fiction","Historical Fiction","Adventure",
            "Literary Fiction"
        ]
    },
    "Non-Fiction":{
        hasSubgenres:true,
        subgenres:["History","Politics & International Relations",
            "Psychology","Philosophy","Self-Development",
            "Biography & Memoir","Economics"
        ]
    },
    "Technology, Science and Academics":{
        hasSubgenres:false,
        subgenres:[]
    }
};
export const MAIN_GENRES=Object.keys(GENRE_TAXONOMY);